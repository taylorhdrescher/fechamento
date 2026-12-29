"""Painel, fechamento do mês, caixa de saída e rotina."""

from __future__ import annotations

import csv
import io
from datetime import date, datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app import regras
from app.config import get_settings
from app.db import SessionLocal
from app.deps import Db, Prof
from app.models import Cobranca, Mensagem, Paciente, Sessao, agora_utc
from app.regras import StatusCobranca, StatusSessao
from app.saidas import cobranca_atrasada, sessao_saida
from app.schemas import Fechamento, ItemFechamento, MarcarRecibos
from app.security import decifrar
from app.servicos import agora_local, executar_rotina, hoje_local, utc_para_local

router = APIRouter(tags=["painel"])


@router.get("/api/painel")
def painel(prof: Prof, db: Db) -> dict:
    hoje = hoje_local()
    agora = agora_local()
    inicio_mes = hoje.replace(day=1)
    cobrancas = db.scalars(select(Cobranca).where(Cobranca.profissional_id == prof.id, Cobranca.status != StatusCobranca.CANCELADA)).all()

    pendentes = [c for c in cobrancas if c.status == StatusCobranca.PENDENTE]
    atrasadas = [c for c in pendentes if cobranca_atrasada(c)]
    pagas = [c for c in cobrancas if c.status == StatusCobranca.PAGA and c.pago_em]

    # Receita dos últimos 6 meses (pelo dia em que o dinheiro entrou).
    meses: list[dict] = []
    ano, mes = hoje.year, hoje.month
    for _ in range(6):
        meses.append({"mes": f"{ano:04d}-{mes:02d}", "recebido": 0})
        ano, mes = (ano - 1, 12) if mes == 1 else (ano, mes - 1)
    meses.reverse()
    por_mes = {m["mes"]: m for m in meses}
    for c in pagas:
        chave = regras.referencia_mes(utc_para_local(c.pago_em).date())
        if chave in por_mes:
            por_mes[chave]["recebido"] += c.valor_pago_centavos or c.valor_centavos

    sessoes_mes = db.scalars(
        select(Sessao).where(
            Sessao.profissional_id == prof.id,
            Sessao.inicio >= datetime.combine(inicio_mes, time.min),
            Sessao.inicio < datetime.combine(hoje + timedelta(days=1), time.min),
        )
    ).all()
    realizadas = sum(1 for s in sessoes_mes if s.status == StatusSessao.REALIZADA)
    faltas = sum(1 for s in sessoes_mes if s.status == StatusSessao.FALTA)

    proximas = db.scalars(
        select(Sessao)
        .where(Sessao.profissional_id == prof.id, Sessao.status == StatusSessao.AGENDADA, Sessao.inicio >= agora - timedelta(hours=1))
        .order_by(Sessao.inicio)
        .limit(6)
    ).all()
    # Sessões que já passaram e ninguém marcou se aconteceram.
    sem_registro = db.scalars(
        select(Sessao)
        .where(Sessao.profissional_id == prof.id, Sessao.status == StatusSessao.AGENDADA, Sessao.inicio < agora - timedelta(minutes=30))
        .order_by(Sessao.inicio.desc())
        .limit(20)
    ).all()

    fechamento_anterior = _montar_fechamento(db, prof, *_mes_anterior(hoje))
    recebido_mes = por_mes[regras.referencia_mes(hoje)]["recebido"]
    previsto_mes = recebido_mes + sum(c.valor_centavos for c in pendentes if c.vencimento <= _fim_do_mes(hoje))

    return {
        "hoje": hoje.isoformat(),
        "recebido_mes": recebido_mes,
        "previsto_mes": previsto_mes,
        "a_receber": sum(c.valor_centavos for c in pendentes),
        "atrasado": sum(c.valor_centavos for c in atrasadas),
        "pacientes_atrasados": len({c.paciente_id for c in atrasadas}),
        "sessoes_realizadas_mes": realizadas,
        "faltas_mes": faltas,
        "taxa_faltas": round(faltas / (realizadas + faltas) * 100) if (realizadas + faltas) else 0,
        "receita_meses": meses,
        "proximas": [sessao_saida(prof, s) for s in proximas],
        "sem_registro": [sessao_saida(prof, s) for s in sem_registro],
        "pacientes_ativos": len(db.scalars(select(Paciente.id).where(Paciente.profissional_id == prof.id, Paciente.ativo.is_(True))).all()),
        "fechamento_anterior": {
            "mes": fechamento_anterior.mes,
            "recibos_pendentes": fechamento_anterior.recibos_pendentes,
            "prazo_carne_leao": fechamento_anterior.prazo_carne_leao.isoformat(),
            "dias_para_prazo": fechamento_anterior.dias_para_prazo,
        },
    }


def _mes_anterior(d: date) -> tuple[int, int]:
    return (d.year - 1, 12) if d.month == 1 else (d.year, d.month - 1)


def _fim_do_mes(d: date) -> date:
    return regras.data_no_mes(d.year, d.month, 31)


def _montar_fechamento(db: Db, prof, ano: int, mes: int) -> Fechamento:
    # Busca com folga de 1 dia (pago_em está em UTC) e filtra pelo dia local.
    inicio = datetime(ano, mes, 1) - timedelta(days=1)
    fim = datetime(*regras.proximo_mes(ano, mes), 1) + timedelta(days=1)
    cobrancas = db.scalars(
        select(Cobranca).where(
            Cobranca.profissional_id == prof.id,
            Cobranca.status == StatusCobranca.PAGA,
            Cobranca.pago_em >= inicio,
            Cobranca.pago_em < fim,
        )
    ).all()
    itens: list[ItemFechamento] = []
    for c in cobrancas:
        dia = utc_para_local(c.pago_em).date()
        if (dia.year, dia.month) != (ano, mes):
            continue
        cpf = decifrar(c.paciente.cpf_cifrado)
        itens.append(
            ItemFechamento(
                cobranca_id=c.id,
                paciente_id=c.paciente_id,
                paciente=c.paciente.nome,
                cpf=regras.formatar_cpf(cpf),
                cpf_valido=regras.cpf_valido(cpf),
                descricao=c.descricao,
                valor_centavos=c.valor_pago_centavos or c.valor_centavos,
                pago_em=dia,
                recibo_emitido=c.recibo_emitido_em is not None,
            )
        )
    itens.sort(key=lambda i: (i.recibo_emitido, i.pago_em, i.paciente))
    resumo = regras.resumir_fechamento(
        [regras.Pagamento(i.cobranca_id, i.paciente, i.valor_centavos, i.pago_em, i.recibo_emitido) for i in itens], ano, mes
    )
    return Fechamento(
        mes=f"{ano:04d}-{mes:02d}",
        total_recebido=resumo.total_recebido,
        quantidade=resumo.quantidade,
        recibos_pendentes=resumo.recibos_pendentes,
        valor_sem_recibo=resumo.valor_sem_recibo,
        prazo_carne_leao=resumo.prazo_carne_leao,
        dias_para_prazo=(resumo.prazo_carne_leao - hoje_local()).days,
        sem_cpf=sum(1 for i in itens if not i.cpf_valido),
        itens=itens,
    )


def _ler_mes(mes: str) -> tuple[int, int]:
    try:
        return regras.ler_mes(mes)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/api/fechamento", response_model=Fechamento)
def fechamento(prof: Prof, db: Db, mes: Annotated[str, Query(max_length=7)]) -> Fechamento:
    return _montar_fechamento(db, prof, *_ler_mes(mes))


@router.post("/api/fechamento/recibos")
def marcar_recibos(dados: MarcarRecibos, prof: Prof, db: Db) -> dict[str, int]:
    cobrancas = db.scalars(
        select(Cobranca).where(
            Cobranca.id.in_(dados.cobranca_ids), Cobranca.profissional_id == prof.id, Cobranca.status == StatusCobranca.PAGA
        )
    ).all()
    atualizadas = 0
    for c in cobrancas:
        # Sem CPF válido não existe recibo no Receita Saúde: não marca.
        if dados.emitido and not regras.cpf_valido(decifrar(c.paciente.cpf_cifrado)):
            continue
        c.recibo_emitido_em = agora_utc() if dados.emitido else None
        atualizadas += 1
    db.commit()
    return {"atualizadas": atualizadas}


@router.get("/api/fechamento.csv")
def fechamento_csv(prof: Prof, db: Db, mes: Annotated[str, Query(max_length=7)]) -> StreamingResponse:
    f = _montar_fechamento(db, prof, *_ler_mes(mes))
    saida = io.StringIO()
    escritor = csv.writer(saida, delimiter=";")
    escritor.writerow(["Data do pagamento", "Paciente", "CPF", "Descrição", "Valor", "Recibo emitido"])
    for i in f.itens:
        # Planilhas executam células que começam com = + - @: o apóstrofo evita isso.
        nome = ("'" + i.paciente) if i.paciente[:1] in "=+-@" else i.paciente
        valor = f"{i.valor_centavos / 100:.2f}".replace(".", ",")
        escritor.writerow([i.pago_em.strftime("%d/%m/%Y"), nome, i.cpf, i.descricao, valor, "sim" if i.recibo_emitido else "não"])
    conteudo = "\ufeff" + saida.getvalue()  # BOM: o Excel abre os acentos certinho
    return StreamingResponse(
        iter([conteudo]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="fechamento-{f.mes}.csv"'},
    )


@router.get("/api/mensagens")
def mensagens(prof: Prof, db: Db) -> list[dict]:
    itens = db.scalars(
        select(Mensagem).where(Mensagem.profissional_id == prof.id).order_by(Mensagem.criada_em.desc(), Mensagem.id.desc()).limit(100)
    ).all()
    pacientes = {p.id: p for p in db.scalars(select(Paciente).where(Paciente.profissional_id == prof.id))}
    return [
        {
            "id": m.id,
            "tipo": m.tipo,
            "canal": m.canal,
            "para": m.para,
            "paciente": pacientes[m.paciente_id].nome if m.paciente_id in pacientes else "",
            "telefone": pacientes[m.paciente_id].telefone if m.paciente_id in pacientes else "",
            "texto": m.texto,
            "criada_em": m.criada_em.isoformat(),
        }
        for m in itens
    ]


@router.post("/api/rotina")
def rotina(prof: Prof) -> dict[str, int]:
    """Roda a rotina agora (o servidor também roda sozinho de hora em hora)."""
    with SessionLocal() as db:
        return executar_rotina(db)


@router.post("/api/rotina/externa")
def rotina_externa(x_segredo_rotina: Annotated[str | None, Header()] = None) -> dict[str, int]:
    """Para um agendador externo (cron) chamar, com segredo no cabeçalho."""
    import hmac

    segredo = get_settings().segredo_rotina
    if not segredo or not x_segredo_rotina or not hmac.compare_digest(segredo, x_segredo_rotina):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Não autorizado.")
    with SessionLocal() as db:
        return executar_rotina(db)
