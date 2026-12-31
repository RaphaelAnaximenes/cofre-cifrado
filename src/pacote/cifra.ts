import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto'
import { Leitor } from './leitor.ts'

/**
 * AES-256-GCM em blocos, para cifrar e conferir sem guardar o arquivo inteiro.
 * Cada bloco tem nonce próprio (prefixo aleatório + contador) e autentica o cabeçalho e a marca de fim.
 * Assim, trocar a ordem, cortar o final ou alterar um byte é detectado.
 */
const MAGICO = Buffer.from('COFRE1')
const SAL = 16
const PREFIXO = 8
const TAG = 16
const BLOCO = 64 * 1024

const derivar = (senha: string, sal: Buffer) =>
  new Promise<Buffer>((ok, falha) =>
    scrypt(senha, sal, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? falha(e) : ok(k))))

const nonce = (prefixo: Buffer, contador: number) => {
  const b = Buffer.alloc(12)
  prefixo.copy(b)
  b.writeUInt32BE(contador, PREFIXO)
  return b
}

export async function* cifrar(fluxo: AsyncIterable<Buffer>, senha: string): AsyncGenerator<Buffer> {
  if (senha.length < 12) throw new Error('A senha precisa ter pelo menos 12 caracteres')
  const sal = randomBytes(SAL)
  const prefixo = randomBytes(PREFIXO)
  const cabecalho = Buffer.concat([MAGICO, sal, prefixo])
  const chave = await derivar(senha, sal)
  let contador = 0

  const selar = (dados: Buffer, fim: boolean) => {
    const marca = Buffer.alloc(5)
    marca.writeUInt8(fim ? 1 : 0)
    marca.writeUInt32BE(dados.length, 1)
    const c = createCipheriv('aes-256-gcm', chave, nonce(prefixo, contador++))
    c.setAAD(Buffer.concat([cabecalho, marca]))
    return Buffer.concat([marca, c.update(dados), c.final(), c.getAuthTag()])
  }

  yield cabecalho
  let sobra = Buffer.alloc(0)
  for await (const pedaco of fluxo) {
    sobra = Buffer.concat([sobra, pedaco])
    let i = 0
    for (; sobra.length - i > BLOCO; i += BLOCO) yield selar(sobra.subarray(i, i + BLOCO), false)
    sobra = sobra.subarray(i)
  }
  yield selar(sobra, true)
}

export async function* decifrar(fluxo: AsyncIterable<Buffer>, senha: string): AsyncGenerator<Buffer> {
  const leitor = new Leitor(fluxo)
  const exigir = async (n: number) => {
    const b = await leitor.exatos(n)
    if (!b) throw new Error('Pacote cortado')
    return b
  }
  const cabecalho = await exigir(MAGICO.length + SAL + PREFIXO)
  if (!cabecalho.subarray(0, MAGICO.length).equals(MAGICO)) throw new Error('Formato desconhecido')
  const prefixo = cabecalho.subarray(MAGICO.length + SAL)
  const chave = await derivar(senha, cabecalho.subarray(MAGICO.length, MAGICO.length + SAL))

  for (let contador = 0; ; contador++) {
    const marca = await exigir(5)
    const tamanho = marca.readUInt32BE(1)
    if (tamanho > BLOCO) throw new Error('Bloco inválido')
    const corpo = await exigir(tamanho + TAG)
    const d = createDecipheriv('aes-256-gcm', chave, nonce(prefixo, contador))
    d.setAAD(Buffer.concat([cabecalho, marca]))
    d.setAuthTag(corpo.subarray(tamanho))
    let claro: Buffer
    try {
      claro = Buffer.concat([d.update(corpo.subarray(0, tamanho)), d.final()])
    } catch {
      throw new Error('Senha errada ou pacote alterado')
    }
    if (claro.length) yield claro
    if (marca.readUInt8() === 1) {
      if (await leitor.exatos(1)) throw new Error('Há dados depois do fim do pacote')
      return
    }
  }
}
