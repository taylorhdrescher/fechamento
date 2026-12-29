from app import pix


def test_crc16_valor_de_referencia():
    # Valor de referência do CRC-16/CCITT-FALSE para "123456789".
    assert pix.crc16_ccitt("123456789") == "29B1"


def test_br_code_bem_formado():
    codigo = pix.br_code(chave="ana@exemplo.com", nome="Dra. Ana Lima", cidade="São Paulo", valor_centavos=18000, txid="ABC123")
    assert codigo.startswith("000201")
    assert "br.gov.bcb.pix" in codigo
    assert "5406180.00" in codigo
    assert "6009SAO PAULO" in codigo  # sem acento, maiúsculo
    corpo, crc = codigo[:-4], codigo[-4:]
    assert corpo.endswith("6304")
    assert pix.crc16_ccitt(corpo) == crc


def test_valor_zero_e_recusado():
    try:
        pix.br_code(chave="x", nome="y", cidade="z", valor_centavos=0, txid="1")
    except ValueError:
        return
    raise AssertionError


def test_assinatura_do_webhook():
    corpo = b'{"a":1}'
    assinatura = pix.assinar("s3gredo", 1000, corpo)
    assert pix.assinatura_valida("s3gredo", "1000", assinatura, corpo, agora=1100)
    assert not pix.assinatura_valida("outro", "1000", assinatura, corpo, agora=1100)
    assert not pix.assinatura_valida("s3gredo", "1000", assinatura, b'{"a":2}', agora=1100)
    # Aviso antigo (replay) é recusado.
    assert not pix.assinatura_valida("s3gredo", "1000", assinatura, corpo, agora=1000 + 301)
    assert not pix.assinatura_valida("s3gredo", None, assinatura, corpo)
