export type Modelo = "por_sessao" | "pacote" | "mensal";
export type StatusSessao = "agendada" | "realizada" | "falta" | "cancelada";
export type StatusCobranca = "pendente" | "paga" | "cancelada";

export type Profissional = {
  id: number;
  nome: string;
  email: string;
  profissao: string;
  registro: string;
  chave_pix: string;
  cidade: string;
  antecedencia_cancelamento_horas: number;
  cobra_falta: boolean;
  prazo_pagamento_dias: number;
  lembrete_dias_antes: number;
  mensagem_lembrete: string;
  demo: boolean;
};

export type Paciente = {
  id: number;
  nome: string;
  email: string;
  telefone: string;
  cpf_mascarado: string;
  tem_cpf: boolean;
  modelo: Modelo;
  valor_sessao_centavos: number;
  valor_mensal_centavos: number;
  dia_vencimento: number;
  sessoes_por_pacote: number;
  ativo: boolean;
  em_aberto_centavos: number;
  atrasado_centavos: number;
  saldo_pacote: number | null;
  proxima_sessao: string | null;
  situacao: "em_dia" | "pendente" | "atrasado";
};

export type Sessao = {
  id: number;
  paciente_id: number;
  paciente_nome: string;
  inicio: string;
  duracao_min: number;
  status: StatusSessao;
  abonada: boolean;
  cobravel: boolean;
  observacao: string;
  cobranca_id: number | null;
  cobranca_status: StatusCobranca | null;
};

export type Cobranca = {
  id: number;
  paciente_id: number;
  paciente_nome: string;
  referencia: string;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  status: StatusCobranca;
  atrasada: boolean;
  pix_copia_e_cola: string;
  pago_em: string | null;
  valor_pago_centavos: number | null;
  recibo_emitido: boolean;
};

export type Painel = {
  hoje: string;
  recebido_mes: number;
  previsto_mes: number;
  a_receber: number;
  atrasado: number;
  pacientes_atrasados: number;
  sessoes_realizadas_mes: number;
  faltas_mes: number;
  taxa_faltas: number;
  receita_meses: { mes: string; recebido: number }[];
  proximas: Sessao[];
  sem_registro: Sessao[];
  pacientes_ativos: number;
  fechamento_anterior: { mes: string; recibos_pendentes: number; prazo_carne_leao: string; dias_para_prazo: number };
};

export type ItemFechamento = {
  cobranca_id: number;
  paciente_id: number;
  paciente: string;
  cpf: string;
  cpf_valido: boolean;
  descricao: string;
  valor_centavos: number;
  pago_em: string;
  recibo_emitido: boolean;
};

export type Fechamento = {
  mes: string;
  total_recebido: number;
  quantidade: number;
  recibos_pendentes: number;
  valor_sem_recibo: number;
  prazo_carne_leao: string;
  dias_para_prazo: number;
  sem_cpf: number;
  itens: ItemFechamento[];
};

export type Mensagem = {
  id: number;
  tipo: "antes" | "no_dia" | "atraso";
  canal: "email" | "whatsapp";
  para: string;
  paciente: string;
  telefone: string;
  texto: string;
  criada_em: string;
};

export type PortalCobranca = {
  id: number;
  descricao: string;
  valor_centavos: number;
  vencimento: string;
  status: StatusCobranca;
  atrasada: boolean;
  pix_copia_e_cola: string;
  pago_em: string | null;
};

export type Portal = {
  paciente: string;
  profissional: string;
  profissao: string;
  registro: string;
  antecedencia_cancelamento_horas: number;
  cobra_falta: boolean;
  sessoes: { id: number; inicio: string; duracao_min: number; status: StatusSessao; pode_cancelar: boolean; cancelar_vira_falta: boolean }[];
  em_aberto: PortalCobranca[];
  pagas: PortalCobranca[];
  total_em_aberto: number;
};
