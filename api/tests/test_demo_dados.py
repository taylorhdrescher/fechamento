from app.demo import criar_demo
from app.models import Paciente
from app.saidas import paciente_saida


def test_demo_tem_um_pouco_de_tudo(db):
    prof = criar_demo(db)
    saidas = {p.nome: paciente_saida(db, prof, p) for p in db.query(Paciente).all()}
    for nome, s in saidas.items():
        print(nome, s.modelo, s.situacao, s.em_aberto_centavos, s.atrasado_centavos, s.saldo_pacote)
    assert saidas["Bruno Esteves"].situacao == "atrasado"
    assert any(s.situacao == "em_dia" for s in saidas.values())
    for s in saidas.values():
        if s.saldo_pacote is not None:
            assert -1 <= s.saldo_pacote <= 5, (s.nome, s.saldo_pacote)
