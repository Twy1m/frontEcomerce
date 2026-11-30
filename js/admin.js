// Painel do administrador: visão geral, pedidos (mudar status), produtos, categorias e cupons.
//
// Proteção de acesso: o tipo salvo no localStorage NÃO é confiável (qualquer um edita).
// A página só aparece depois que o servidor confirma em GET /usuarios/me que é admin.
// E mesmo que alguém force a página a aparecer, os dados vêm de rotas com "somenteAdmin".
const API_URL = 'https://backecomerce-production.up.railway.app'
const ESTOQUE_BAIXO = 3

const irParaLogin = () => window.location.replace(`./login.html?voltar=${encodeURIComponent('admin.html')}`)

if (!localStorage.getItem('token')) irParaLogin()

const pagina = document.querySelector('.pagina-admin')
const carregando = document.querySelector('.admin-carregando')
const saudacao = document.querySelector('.admin-saudacao')
const expira = document.querySelector('.admin-expira')

const STATUS = { PENDENTE: 'Pendente', PAGO: 'Pago', ENVIADO: 'Enviado', ENTREGUE: 'Entregue', CANCELADO: 'Cancelado' }

// mesmas regras do backend (pedido.service.js): para onde cada status pode ir
const TRANSICOES = {
    PENDENTE: ['PAGO', 'CANCELADO'],
    PAGO: ['ENVIADO', 'CANCELADO'],
    ENVIADO: ['ENTREGUE'],
    ENTREGUE: [],
    CANCELADO: []
}
const ROTULO_ACAO = {
    PAGO: 'Marcar como pago',
    ENVIADO: 'Marcar como enviado',
    ENTREGUE: 'Marcar como entregue',
    CANCELADO: 'Cancelar pedido'
}

// ================= utilidades =================

function criarElemento(tag, classe, texto) {
    const el = document.createElement(tag)
    if (classe) el.className = classe
    if (texto !== undefined) el.textContent = texto
    return el
}

function criarBotao(texto, classe = 'btn-secundario') {
    const botao = criarElemento('button', classe, texto)
    botao.type = 'button'
    return botao
}

const formatarPreco = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const formatarData = (iso) =>
    new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const formatarDia = (iso) => new Date(iso).toLocaleDateString('pt-BR')
const centavos = (v) => Math.round(Number(v) * 100)

function avisar(el, texto, tipo = 'erro') {
    el.textContent = texto
    el.className = `perfil-aviso ${tipo}`
    el.hidden = false
}

function sair() {
    localStorage.removeItem('token')
    localStorage.removeItem('usuario')
    localStorage.removeItem('carrinho')
    window.location.href = './login.html'
}
document.querySelector('#btn-sair-admin').addEventListener('click', sair)

async function api(rota, { method = 'GET', body } = {}) {
    let resposta
    try {
        resposta = await fetch(`${API_URL}${rota}`, {
            method,
            headers: {
                'Content-Type': 'application/json',
                authorization: `Bearer ${localStorage.getItem('token')}`
            },
            body: body ? JSON.stringify(body) : undefined
        })
    } catch {
        throw new Error('Não foi possível conectar ao servidor.')
    }

    if (resposta.status === 401) {
        // token vencido (a sessão de admin dura 2 h)
        localStorage.removeItem('token')
        irParaLogin()
        throw new Error('Sessão expirada')
    }
    const dados = resposta.status === 204 ? null : await resposta.json().catch(() => null)
    if (!resposta.ok) {
        const erro = new Error(dados?.message || 'Algo deu errado')
        erro.status = resposta.status
        throw erro
    }
    return dados
}

// botão que pede confirmação: o primeiro clique troca o texto, o segundo executa
function comConfirmacao(botao, textoConfirmar, acao) {
    const textoOriginal = botao.textContent
    let timer = null
    botao.addEventListener('click', () => {
        if (!botao.classList.contains('confirmando')) {
            botao.classList.add('confirmando')
            botao.textContent = textoConfirmar
            timer = setTimeout(() => {
                botao.classList.remove('confirmando')
                botao.textContent = textoOriginal
            }, 4000)
            return
        }
        clearTimeout(timer)
        botao.classList.remove('confirmando')
        botao.textContent = textoOriginal
        acao()
    })
}

// ---------- campos de formulário ----------

function campo(rotulo, nome, { valor = '', obrigatorio = true, tipo = 'text', ...attrs } = {}) {
    const label = criarElemento('label', 'login-campo')
    label.appendChild(criarElemento('span', '', obrigatorio ? rotulo : `${rotulo} (opcional)`))
    const input = criarElemento('input')
    input.type = tipo
    input.name = nome
    input.value = valor ?? ''
    input.required = obrigatorio
    Object.assign(input, attrs)
    label.appendChild(input)
    return label
}

function campoTexto(rotulo, nome, valor = '') {
    const label = criarElemento('label', 'login-campo admin-campo-largo')
    label.appendChild(criarElemento('span', '', rotulo))
    const area = criarElemento('textarea')
    area.name = nome
    area.rows = 4
    area.required = true
    area.value = valor ?? ''
    label.appendChild(area)
    return label
}

function campoSelect(rotulo, nome, opcoes, valor) {
    const label = criarElemento('label', 'login-campo')
    label.appendChild(criarElemento('span', '', rotulo))
    const select = criarElemento('select')
    select.name = nome
    select.required = true
    select.appendChild(new Option('Selecione', ''))
    opcoes.forEach(([v, texto]) => select.appendChild(new Option(texto, v)))
    select.value = valor ?? ''
    label.appendChild(select)
    return label
}

function campoMarcar(rotulo, nome, marcado) {
    const label = criarElemento('label', 'endereco-checkbox')
    const check = criarElemento('input')
    check.type = 'checkbox'
    check.name = nome
    check.checked = Boolean(marcado)
    label.append(check, document.createTextNode(` ${rotulo}`))
    return label
}

// Monta o formulário padrão (borda preta, grade de campos, Salvar/Cancelar) dentro de "lugar".
// "salvar" recebe o form e lança Error para mostrar a mensagem embaixo dos campos.
function abrirFormulario(lugar, { titulo, campos, extras = [], salvar, aoFechar }) {
    lugar.innerHTML = ''
    const form = criarElemento('form', 'endereco-form')
    form.noValidate = true
    form.appendChild(criarElemento('h3', 'endereco-form-titulo', titulo))

    const grade = criarElemento('div', 'endereco-grade')
    grade.append(...campos)
    form.appendChild(grade)
    extras.forEach((el) => form.appendChild(el))

    const aviso = criarElemento('p', 'perfil-aviso erro')
    aviso.setAttribute('role', 'alert')
    aviso.hidden = true

    const botoes = criarElemento('div', 'endereco-form-botoes')
    const btnSalvar = criarElemento('button', 'btn-login', 'Salvar')
    btnSalvar.type = 'submit'
    const btnCancelar = criarBotao('Cancelar')
    const fechar = () => {
        lugar.innerHTML = ''
        aoFechar?.()
    }
    btnCancelar.addEventListener('click', fechar)
    botoes.append(btnSalvar, btnCancelar)
    form.append(aviso, botoes)

    form.addEventListener('submit', async (e) => {
        e.preventDefault()
        aviso.hidden = true

        // campos obrigatórios vazios: avisa e foca o primeiro
        const vazio = [...form.elements].find((el) => el.required && !String(el.value).trim())
        if (vazio) {
            aviso.textContent = 'Preencha todos os campos obrigatórios.'
            aviso.hidden = false
            vazio.focus()
            return
        }

        btnSalvar.disabled = true
        btnSalvar.textContent = 'Salvando...'
        try {
            await salvar(form)
            fechar()
        } catch (err) {
            if (err.message === 'Sessão expirada') return
            aviso.textContent = err.message
            aviso.hidden = false
            btnSalvar.disabled = false
            btnSalvar.textContent = 'Salvar'
        }
    })

    lugar.appendChild(form)
    lugar.scrollIntoView({ block: 'nearest' })
    form.querySelector('input, textarea, select')?.focus()
    return form
}

// tabela simples: colunas = [{ titulo, classe }], linhas = arrays de células (texto ou elemento)
function criarTabela(colunas, linhas) {
    const envoltorio = criarElemento('div', 'admin-tabela-envoltorio')
    const tabela = criarElemento('table', 'admin-tabela')
    const thead = criarElemento('thead')
    const cabecalho = criarElemento('tr')
    colunas.forEach((c) => cabecalho.appendChild(criarElemento('th', c.classe || '', c.titulo)))
    thead.appendChild(cabecalho)

    const tbody = criarElemento('tbody')
    linhas.forEach((celulas) => {
        const tr = criarElemento('tr')
        celulas.forEach((conteudo, i) => {
            const td = criarElemento('td', colunas[i].classe || '')
            if (conteudo instanceof Node) td.appendChild(conteudo)
            else td.textContent = conteudo
            tr.appendChild(td)
        })
        tbody.appendChild(tr)
    })

    tabela.append(thead, tbody)
    envoltorio.appendChild(tabela)
    return envoltorio
}

function acoes(...botoes) {
    const div = criarElemento('div', 'admin-acoes')
    div.append(...botoes)
    return div
}

const selo = (texto, classe = '') => criarElemento('span', `admin-selo ${classe}`.trim(), texto)

// ================= sessão =================

// só para mostrar "sessão expira às 16:30": o conteúdo do JWT é público (base64);
// quem decide se o token vale é o servidor
function expiracaoDoToken() {
    try {
        const payload = JSON.parse(atob(localStorage.getItem('token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
        return payload.exp ? new Date(payload.exp * 1000) : null
    } catch {
        return null
    }
}

function mostrarExpiracao() {
    const quando = expiracaoDoToken()
    if (!quando) return
    const atualizar = () => {
        const minutos = Math.round((quando - Date.now()) / 60000)
        if (minutos <= 0) {
            expira.textContent = 'Sessão expirada'
            irParaLogin()
            return
        }
        const hora = quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        expira.textContent = `Sessão expira às ${hora} (${minutos} min)`
    }
    atualizar()
    setInterval(atualizar, 30000)
}

// ================= dados (guardados para as abas não buscarem tudo de novo) =================

const dados = { pedidos: null, produtos: null, categorias: null, cupons: null }

const carregar = {
    pedidos: async () => (dados.pedidos = await api('/pedidos')),
    produtos: async () => (dados.produtos = await api('/produtos?inativos=true')),
    categorias: async () => (dados.categorias = await api('/categorias')),
    cupons: async () => (dados.cupons = await api('/cupons'))
}

// ================= abas =================

const abas = [...document.querySelectorAll('[role="tab"]')]
const NOMES_ABAS = abas.map((a) => a.dataset.aba)

// o que cada aba precisa e como desenha
const ABAS = {
    geral: { precisa: ['pedidos', 'produtos'], desenhar: desenharGeral },
    pedidos: { precisa: ['pedidos'], desenhar: desenharPedidos },
    produtos: { precisa: ['produtos', 'categorias'], desenhar: desenharProdutos },
    categorias: { precisa: ['categorias', 'produtos'], desenhar: desenharCategorias },
    cupons: { precisa: ['cupons'], desenhar: desenharCupons }
}

let abaAtual = null

async function abrirAba(nome, { focar = false } = {}) {
    if (!NOMES_ABAS.includes(nome)) nome = 'geral'
    abaAtual = nome

    abas.forEach((aba) => {
        const ativa = aba.dataset.aba === nome
        aba.setAttribute('aria-selected', ativa)
        aba.tabIndex = ativa ? 0 : -1
        document.getElementById(aba.getAttribute('aria-controls')).hidden = !ativa
        if (ativa && focar) aba.focus()
    })
    if (window.location.hash !== `#${nome}`) history.replaceState(null, '', `#${nome}`)

    try {
        // pedidos chegam a qualquer hora: sempre busca de novo ao abrir a aba.
        // O resto (produtos, categorias, cupons) só muda pelo próprio painel, então fica guardado.
        const buscar = ABAS[nome].precisa.filter((k) => dados[k] === null || k === 'pedidos')
        await Promise.all(buscar.map((k) => carregar[k]()))
        if (abaAtual === nome) ABAS[nome].desenhar()
    } catch (err) {
        if (err.message === 'Sessão expirada') return
        document.getElementById(`painel-${nome}`).querySelectorAll('[class^="admin-lista"], .admin-resumo, .admin-ultimos, .admin-estoque')
            .forEach((el) => (el.textContent = err.message))
    }
}

abas.forEach((aba, i) => {
    aba.addEventListener('click', () => abrirAba(aba.dataset.aba))
    // setas trocam de aba (padrão de acessibilidade para abas)
    aba.addEventListener('keydown', (e) => {
        const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
        if (!passo) return
        e.preventDefault()
        abrirAba(abas[(i + passo + abas.length) % abas.length].dataset.aba, { focar: true })
    })
})
window.addEventListener('hashchange', () => abrirAba(window.location.hash.slice(1)))

// depois de mudar algo: esquece os dados afetados e redesenha a aba aberta
async function recarregar(...chaves) {
    chaves.forEach((k) => (dados[k] = null))
    await abrirAba(abaAtual)
}

// ================= visão geral =================

function cartaoResumo(titulo, valor, detalhe, aba) {
    const cartao = criarElemento(aba ? 'a' : 'div', 'admin-cartao')
    if (aba) cartao.href = `#${aba}`
    cartao.append(criarElemento('span', 'admin-cartao-titulo', titulo), criarElemento('strong', 'admin-cartao-valor', valor))
    if (detalhe) cartao.appendChild(criarElemento('span', 'admin-cartao-detalhe', detalhe))
    return cartao
}

function desenharGeral() {
    const { pedidos, produtos } = dados
    const resumo = document.querySelector('.admin-resumo')
    resumo.innerHTML = ''
    const porStatus = (s) => pedidos.filter((p) => p.status === s)
    const ativos = produtos.filter((p) => p.ativo)
    const semEstoque = ativos.filter((p) => p.estoque <= 0)
    const faturado = pedidos
        .filter((p) => ['PAGO', 'ENVIADO', 'ENTREGUE'].includes(p.status))
        .reduce((soma, p) => soma + centavos(p.valor_total), 0)

    resumo.append(
        cartaoResumo('Pedidos pendentes', String(porStatus('PENDENTE').length), 'aguardando pagamento', 'pedidos'),
        cartaoResumo('A enviar', String(porStatus('PAGO').length), 'pagos, ainda não enviados', 'pedidos'),
        cartaoResumo('Produtos ativos', String(ativos.length), `${semEstoque.length} sem estoque`, 'produtos'),
        cartaoResumo('Faturado', formatarPreco(faturado / 100), 'pedidos pagos, enviados e entregues')
    )

    // últimos pedidos
    const ultimos = document.querySelector('.admin-ultimos')
    ultimos.innerHTML = ''
    if (!pedidos.length) {
        ultimos.appendChild(criarElemento('p', 'perfil-vazio', 'Nenhum pedido ainda.'))
    } else {
        ultimos.appendChild(
            criarTabela(
                [{ titulo: 'Pedido' }, { titulo: 'Cliente' }, { titulo: 'Data' }, { titulo: 'Status' }, { titulo: 'Total', classe: 'admin-numero' }],
                pedidos.slice(0, 10).map((p) => [
                    `#${p.codPedido}`,
                    p.usuario?.nome ?? '—',
                    formatarData(p.createdAt),
                    criarElemento('span', `pedido-status status-${p.status.toLowerCase()}`, STATUS[p.status] || p.status),
                    formatarPreco(p.valor_total)
                ])
            )
        )
        if (pedidos.length > 10) {
            const mais = criarElemento('a', 'btn-link', `Ver todos os ${pedidos.length} pedidos`)
            mais.href = '#pedidos'
            ultimos.appendChild(mais)
        }
    }

    // estoque baixo
    const estoque = document.querySelector('.admin-estoque')
    estoque.innerHTML = ''
    const baixos = ativos.filter((p) => p.estoque <= ESTOQUE_BAIXO).sort((a, b) => a.estoque - b.estoque)
    if (!baixos.length) {
        estoque.appendChild(criarElemento('p', 'perfil-vazio', `Nenhum produto com ${ESTOQUE_BAIXO} unidades ou menos.`))
        return
    }
    const lista = criarElemento('ul', 'admin-estoque-lista')
    baixos.forEach((p) => {
        const li = criarElemento('li', 'admin-estoque-item')
        const editar = criarElemento('button', 'admin-link', p.nome)
        editar.type = 'button'
        editar.addEventListener('click', async () => {
            await abrirAba('produtos')
            abrirFormProduto(p)
        })
        li.append(editar, criarElemento('span', p.estoque === 0 ? 'admin-estoque-zero' : 'admin-estoque-qtd', p.estoque === 0 ? 'Esgotado' : `${p.estoque} un.`))
        lista.appendChild(li)
    })
    estoque.appendChild(lista)
}

// ================= pedidos =================

const listaPedidos = document.querySelector('.admin-lista-pedidos')
const avisoPedidos = document.querySelector('#aviso-pedidos')
const filtroStatus = document.querySelector('#filtro-status')
const pedidosAbertos = new Set() // mantém aberto o que o admin abriu, mesmo depois de redesenhar

filtroStatus.addEventListener('change', desenharPedidos)

function linhaValor(rotulo, valor) {
    const div = criarElemento('div')
    div.append(criarElemento('dt', '', rotulo), criarElemento('dd', '', valor))
    return div
}

function textoEndereco(e) {
    const complemento = e.complemento ? ` - ${e.complemento}` : ''
    const cep = String(e.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2')
    return `${e.logradouro}, ${e.numero}${complemento} · ${e.bairro} · ${e.cidade}/${e.estado} · CEP ${cep}`
}

async function mudarStatus(pedido, status, botoes) {
    botoes.forEach((b) => (b.disabled = true))
    avisoPedidos.hidden = true
    try {
        await api(`/pedidos/${pedido.codPedido}/status`, { method: 'PATCH', body: { status } })
        avisar(avisoPedidos, `Pedido #${pedido.codPedido} agora está ${STATUS[status].toLowerCase()}.`, 'sucesso')
        // cancelar devolve estoque: os produtos também mudaram
        await recarregar('pedidos', ...(status === 'CANCELADO' ? ['produtos'] : []))
    } catch (err) {
        if (err.message === 'Sessão expirada') return
        avisar(avisoPedidos, err.message) // ex.: outro admin já mudou o status
        await recarregar('pedidos')
    }
}

function criarPedido(pedido) {
    const cartao = criarElemento('details', 'pedido-cartao')
    cartao.open = pedidosAbertos.has(pedido.codPedido)
    cartao.addEventListener('toggle', () => {
        if (cartao.open) pedidosAbertos.add(pedido.codPedido)
        else pedidosAbertos.delete(pedido.codPedido)
    })

    const resumo = criarElemento('summary', 'pedido-resumo')
    const quantidade = pedido.itens.reduce((soma, i) => soma + i.quantidade, 0)
    const info = criarElemento('div', 'pedido-info')
    info.append(
        criarElemento('strong', '', `Pedido #${pedido.codPedido} · ${pedido.usuario?.nome ?? 'Cliente removido'}`),
        criarElemento('span', 'pedido-detalhe', `${formatarData(pedido.createdAt)} · ${quantidade} item(ns)`)
    )
    resumo.append(
        info,
        criarElemento('span', `pedido-status status-${pedido.status.toLowerCase()}`, STATUS[pedido.status] || pedido.status),
        criarElemento('span', 'pedido-total', formatarPreco(pedido.valor_total))
    )

    const corpo = criarElemento('div', 'pedido-corpo')
    if (pedido.usuario?.email) corpo.appendChild(criarElemento('p', 'pedido-detalhe', `Cliente: ${pedido.usuario.email}`))

    const itens = criarElemento('ul', 'pedido-itens')
    pedido.itens.forEach((item) => {
        const li = criarElemento('li', 'pedido-item')
        li.append(
            criarElemento('span', '', item.produto?.nome ?? 'Produto removido'),
            criarElemento('span', 'pedido-detalhe', `${item.quantidade} × ${formatarPreco(item.preco_unitario)}`),
            criarElemento('span', '', formatarPreco(item.subtotal))
        )
        itens.appendChild(li)
    })
    corpo.appendChild(itens)

    const totais = criarElemento('dl', 'pedido-totais')
    if (pedido.desconto > 0) {
        totais.append(
            linhaValor('Subtotal', formatarPreco(pedido.subtotal)),
            linhaValor(`Desconto${pedido.codigo_cupom ? ` (${pedido.codigo_cupom})` : ''}`, `− ${formatarPreco(pedido.desconto)}`)
        )
    }
    totais.appendChild(linhaValor('Total', formatarPreco(pedido.valor_total)))
    corpo.appendChild(totais)

    corpo.appendChild(
        criarElemento(
            'p',
            'pedido-detalhe',
            pedido.endereco_entrega ? `Entrega: ${textoEndereco(pedido.endereco_entrega)}` : 'Entrega: pedido sem endereço registrado'
        )
    )

    // só os próximos passos que o backend aceita
    const proximos = TRANSICOES[pedido.status] || []
    if (proximos.length) {
        const botoes = proximos.map((status) => {
            const cancelar = status === 'CANCELADO'
            const botao = criarBotao(ROTULO_ACAO[status], cancelar ? 'btn-link perigo' : 'btn-secundario')
            return { status, botao, cancelar }
        })
        const todos = botoes.map((b) => b.botao)
        botoes.forEach(({ status, botao, cancelar }) => {
            if (cancelar) comConfirmacao(botao, 'Confirmar cancelamento', () => mudarStatus(pedido, status, todos))
            else botao.addEventListener('click', () => mudarStatus(pedido, status, todos))
        })
        corpo.appendChild(acoes(...todos))
    }

    cartao.append(resumo, corpo)
    return cartao
}

function desenharPedidos() {
    listaPedidos.innerHTML = ''
    const filtro = filtroStatus.value
    const pedidos = filtro ? dados.pedidos.filter((p) => p.status === filtro) : dados.pedidos

    if (!pedidos.length) {
        listaPedidos.appendChild(criarElemento('p', 'perfil-vazio', filtro ? 'Nenhum pedido com esse status.' : 'Nenhum pedido ainda.'))
        return
    }
    pedidos.forEach((p) => listaPedidos.appendChild(criarPedido(p)))
}

// ================= produtos =================

const listaProdutos = document.querySelector('.admin-lista-produtos')
const avisoProdutos = document.querySelector('#aviso-produtos')
const lugarFormProduto = document.querySelector('#form-produto-lugar')
const btnNovoProduto = document.querySelector('#btn-novo-produto')
const buscaProduto = document.querySelector('#busca-produto')
const filtroCategoria = document.querySelector('#filtro-categoria')

btnNovoProduto.addEventListener('click', () => abrirFormProduto())
buscaProduto.addEventListener('input', desenharListaProdutos)
filtroCategoria.addEventListener('change', desenharListaProdutos)

const semAcento = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function desenharProdutos() {
    // opções do filtro de categoria (mantém a escolhida)
    const escolhida = filtroCategoria.value
    filtroCategoria.length = 1
    dados.categorias.forEach((c) => filtroCategoria.appendChild(new Option(c.nome, c.codCategoria)))
    filtroCategoria.value = dados.categorias.some((c) => String(c.codCategoria) === escolhida) ? escolhida : ''
    desenharListaProdutos()
}

function desenharListaProdutos() {
    listaProdutos.innerHTML = ''
    const termo = semAcento(buscaProduto.value.trim())
    const categoria = filtroCategoria.value
    const produtos = dados.produtos.filter(
        (p) => (!termo || semAcento(p.nome).includes(termo)) && (!categoria || String(p.idCategoria) === categoria)
    )

    if (!produtos.length) {
        listaProdutos.appendChild(criarElemento('p', 'perfil-vazio', dados.produtos.length ? 'Nenhum produto encontrado.' : 'Nenhum produto cadastrado.'))
        return
    }

    const linhas = produtos.map((p) => {
        const nome = criarElemento('div', 'admin-produto')
        const img = criarElemento('img')
        img.src = p.imagem_principal
        img.alt = ''
        img.loading = 'lazy'
        const link = criarElemento('a', '', p.nome)
        link.href = `./produto.html?id=${p.codProduto}`
        nome.append(img, link)

        const situacao = criarElemento('div', 'admin-selos')
        situacao.appendChild(p.ativo ? selo('Ativo', 'ok') : selo('Desativado', 'off'))
        if (p.promocao) situacao.appendChild(selo('Promoção'))

        const estoque = criarElemento('span', p.estoque === 0 ? 'admin-estoque-zero' : p.estoque <= ESTOQUE_BAIXO ? 'admin-estoque-qtd' : '', String(p.estoque))

        const editar = criarBotao('Editar', 'btn-link')
        editar.addEventListener('click', () => abrirFormProduto(p))
        const excluir = criarBotao('Excluir', 'btn-link perigo')
        comConfirmacao(excluir, 'Confirmar', () => excluirProduto(p, excluir))

        return [nome, p.categoria?.nome ?? '—', formatarPreco(p.preco), estoque, situacao, acoes(editar, excluir)]
    })

    listaProdutos.appendChild(
        criarTabela(
            [
                { titulo: 'Produto' },
                { titulo: 'Categoria' },
                { titulo: 'Preço', classe: 'admin-numero' },
                { titulo: 'Estoque', classe: 'admin-numero' },
                { titulo: 'Situação' },
                { titulo: 'Ações', classe: 'admin-col-acoes' }
            ],
            linhas
        )
    )
}

async function excluirProduto(produto, botao) {
    botao.disabled = true
    avisoProdutos.hidden = true
    try {
        const resposta = await api(`/produtos/${produto.codProduto}`, { method: 'DELETE' })
        // 204 (sem corpo) = apagado. 200 com mensagem = já tinha sido vendido, então o backend
        // só desativou, para não estragar o histórico de pedidos
        avisar(
            avisoProdutos,
            resposta
                ? `${produto.nome} já foi vendido, então foi desativado (some da loja, mas fica nos pedidos).`
                : `${produto.nome} foi excluído.`,
            'sucesso'
        )
        await recarregar('produtos')
    } catch (err) {
        if (err.message === 'Sessão expirada') return
        avisar(avisoProdutos, err.message)
        botao.disabled = false
    }
}

function abrirFormProduto(produto = null) {
    avisoProdutos.hidden = true
    btnNovoProduto.hidden = true

    const opcoesCategoria = dados.categorias.map((c) => [c.codCategoria, c.nome])
    const marcar = criarElemento('div', 'admin-marcar')
    marcar.append(
        campoMarcar('Em promoção', 'promocao', produto?.promocao),
        campoMarcar('Ativo (aparece na loja)', 'ativo', produto ? produto.ativo : true)
    )

    // pré-visualização da imagem principal
    const previa = criarElemento('img', 'admin-previa')
    previa.alt = 'Pré-visualização da imagem principal'
    const campoImagem = campo('Link da imagem principal', 'imagem_principal', {
        valor: produto?.imagem_principal,
        tipo: 'url',
        maxLength: 255,
        placeholder: 'https://...'
    })
    campoImagem.classList.add('admin-campo-largo')
    const inputImagem = campoImagem.querySelector('input')
    const atualizarPrevia = () => {
        previa.hidden = !inputImagem.value.trim()
        previa.src = inputImagem.value.trim()
    }
    inputImagem.addEventListener('change', atualizarPrevia)
    previa.addEventListener('error', () => (previa.hidden = true))
    atualizarPrevia()

    const extras = [marcar, previa]
    if (produto) extras.push(secaoImagens(produto))

    const nome = campo('Nome', 'nome', { valor: produto?.nome, maxLength: 150 })
    nome.classList.add('admin-campo-largo')

    abrirFormulario(lugarFormProduto, {
        titulo: produto ? `Editar ${produto.nome}` : 'Novo produto',
        campos: [
            nome,
            campoTexto('Descrição', 'descricao', produto?.descricao),
            campo('Preço (R$)', 'preco', { valor: produto?.preco, tipo: 'number', min: '0.01', step: '0.01', inputMode: 'decimal' }),
            campo('Estoque', 'estoque', { valor: produto?.estoque ?? 0, tipo: 'number', min: '0', step: '1', inputMode: 'numeric' }),
            campoSelect('Categoria', 'idCategoria', opcoesCategoria, produto?.idCategoria),
            campoImagem
        ],
        extras,
        aoFechar: () => (btnNovoProduto.hidden = false),
        salvar: async (form) => {
            const f = form.elements
            const corpo = {
                nome: f.nome.value.trim(),
                descricao: f.descricao.value.trim(),
                preco: Number(f.preco.value),
                estoque: Number(f.estoque.value),
                idCategoria: Number(f.idCategoria.value),
                imagem_principal: f.imagem_principal.value.trim(),
                promocao: f.promocao.checked,
                ativo: f.ativo.checked
            }
            if (produto) {
                await api(`/produtos/${produto.codProduto}`, { method: 'PUT', body: corpo })
            } else {
                await api('/produtos', { method: 'POST', body: corpo })
            }
            avisar(avisoProdutos, produto ? `${corpo.nome} atualizado.` : `${corpo.nome} cadastrado.`, 'sucesso')
            await recarregar('produtos')
        }
    })
}

// imagens extras da galeria do produto: salvam na hora, separadas do "Salvar" do formulário
function secaoImagens(produto) {
    const secao = criarElemento('fieldset', 'admin-imagens')
    secao.appendChild(criarElemento('legend', '', 'Imagens extras (galeria)'))
    const grade = criarElemento('div', 'admin-imagens-grade')
    const aviso = criarElemento('p', 'perfil-aviso erro')
    aviso.hidden = true

    const linha = criarElemento('div', 'carrinho-cupom')
    const input = criarElemento('input', 'carrinho-input')
    input.type = 'url'
    input.placeholder = 'https://... (link da imagem)'
    input.setAttribute('aria-label', 'Link da nova imagem')
    input.maxLength = 255
    const btnAdicionar = criarBotao('Adicionar', 'carrinho-btn-cupom')
    linha.append(input, btnAdicionar)
    secao.append(grade, linha, aviso)

    async function carregarImagens() {
        grade.textContent = 'Carregando...'
        try {
            const completo = await api(`/produtos/${produto.codProduto}`) // admin não conta visualização
            grade.innerHTML = ''
            if (!completo.imagens.length) {
                grade.appendChild(criarElemento('p', 'perfil-vazio', 'Nenhuma imagem extra.'))
            }
            completo.imagens.forEach((imagem) => {
                const item = criarElemento('div', 'admin-imagem')
                const img = criarElemento('img')
                img.src = imagem.url_imagem
                img.alt = ''
                const remover = criarBotao('Remover', 'btn-link perigo')
                comConfirmacao(remover, 'Confirmar', async () => {
                    remover.disabled = true
                    try {
                        await api(`/produtos/imagens/${imagem.codImagemProduto}`, { method: 'DELETE' })
                        await carregarImagens()
                    } catch (err) {
                        aviso.textContent = err.message
                        aviso.hidden = false
                        remover.disabled = false
                    }
                })
                item.append(img, remover)
                grade.appendChild(item)
            })
        } catch (err) {
            grade.textContent = err.message
        }
    }

    btnAdicionar.addEventListener('click', async () => {
        aviso.hidden = true
        const url = input.value.trim()
        if (!url) {
            aviso.textContent = 'Cole o link da imagem.'
            aviso.hidden = false
            input.focus()
            return
        }
        btnAdicionar.disabled = true
        try {
            await api(`/produtos/${produto.codProduto}/imagens`, { method: 'POST', body: { url_imagem: url } })
            input.value = ''
            await carregarImagens()
        } catch (err) {
            aviso.textContent = err.message
            aviso.hidden = false
        } finally {
            btnAdicionar.disabled = false
        }
    })
    // Enter no campo adiciona a imagem em vez de enviar o formulário do produto
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault()
            btnAdicionar.click()
        }
    })

    carregarImagens()
    return secao
}

// ================= categorias =================

const listaCategorias = document.querySelector('.admin-lista-categorias')
const avisoCategorias = document.querySelector('#aviso-categorias')
const lugarFormCategoria = document.querySelector('#form-categoria-lugar')
const btnNovaCategoria = document.querySelector('#btn-nova-categoria')

btnNovaCategoria.addEventListener('click', () => abrirFormCategoria())

function desenharCategorias() {
    listaCategorias.innerHTML = ''
    if (!dados.categorias.length) {
        listaCategorias.appendChild(criarElemento('p', 'perfil-vazio', 'Nenhuma categoria cadastrada.'))
        return
    }

    const linhas = dados.categorias.map((c) => {
        const quantos = dados.produtos.filter((p) => p.idCategoria === c.codCategoria).length
        const editar = criarBotao('Editar', 'btn-link')
        editar.addEventListener('click', () => abrirFormCategoria(c))
        const excluir = criarBotao('Excluir', 'btn-link perigo')
        // o backend recusa apagar categoria com produtos; avisa antes
        if (quantos > 0) {
            excluir.disabled = true
            excluir.title = 'Mova ou exclua os produtos desta categoria antes'
        } else {
            comConfirmacao(excluir, 'Confirmar', () => excluirCategoria(c, excluir))
        }
        return [c.nome, criarElemento('span', 'admin-descricao', c.descricao), String(quantos), acoes(editar, excluir)]
    })

    listaCategorias.appendChild(
        criarTabela(
            [{ titulo: 'Nome' }, { titulo: 'Descrição' }, { titulo: 'Produtos', classe: 'admin-numero' }, { titulo: 'Ações', classe: 'admin-col-acoes' }],
            linhas
        )
    )
}

async function excluirCategoria(categoria, botao) {
    botao.disabled = true
    avisoCategorias.hidden = true
    try {
        await api(`/categorias/${categoria.codCategoria}`, { method: 'DELETE' })
        avisar(avisoCategorias, `Categoria ${categoria.nome} excluída.`, 'sucesso')
        await recarregar('categorias')
    } catch (err) {
        if (err.message === 'Sessão expirada') return
        avisar(avisoCategorias, err.message)
        botao.disabled = false
    }
}

function abrirFormCategoria(categoria = null) {
    avisoCategorias.hidden = true
    btnNovaCategoria.hidden = true
    const nome = campo('Nome', 'nome', { valor: categoria?.nome, maxLength: 100 })
    nome.classList.add('admin-campo-largo')

    abrirFormulario(lugarFormCategoria, {
        titulo: categoria ? `Editar ${categoria.nome}` : 'Nova categoria',
        campos: [nome, campoTexto('Descrição', 'descricao', categoria?.descricao)],
        aoFechar: () => (btnNovaCategoria.hidden = false),
        salvar: async (form) => {
            const corpo = { nome: form.elements.nome.value.trim(), descricao: form.elements.descricao.value.trim() }
            if (categoria) {
                await api(`/categorias/${categoria.codCategoria}`, { method: 'PUT', body: corpo })
            } else {
                await api('/categorias', { method: 'POST', body: corpo })
            }
            avisar(avisoCategorias, categoria ? 'Categoria atualizada.' : `Categoria ${corpo.nome} cadastrada. Ela já aparece no menu da loja.`, 'sucesso')
            // o nome da categoria aparece na lista de produtos também
            await recarregar('categorias', 'produtos')
        }
    })
}

// ================= cupons =================

const listaCupons = document.querySelector('.admin-lista-cupons')
const avisoCupons = document.querySelector('#aviso-cupons')
const lugarFormCupom = document.querySelector('#form-cupom-lugar')
const btnNovoCupom = document.querySelector('#btn-novo-cupom')

btnNovoCupom.addEventListener('click', () => abrirFormCupom())

// "2026-12-31" no fuso de quem está usando (o input type=date não entende ISO com hora)
function paraInputData(iso) {
    const d = new Date(iso)
    const doisDigitos = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`
}

function situacaoCupom(c) {
    if (!c.ativo) return selo('Inativo', 'off')
    if (new Date(c.validade) < new Date()) return selo('Expirado', 'off')
    if (c.usos <= 0) return selo('Esgotado', 'off')
    return selo('Valendo', 'ok')
}

function desenharCupons() {
    listaCupons.innerHTML = ''
    if (!dados.cupons.length) {
        listaCupons.appendChild(criarElemento('p', 'perfil-vazio', 'Nenhum cupom cadastrado.'))
        return
    }

    const linhas = dados.cupons.map((c) => {
        const editar = criarBotao('Editar', 'btn-link')
        editar.addEventListener('click', () => abrirFormCupom(c))
        const excluir = criarBotao('Excluir', 'btn-link perigo')
        comConfirmacao(excluir, 'Confirmar', () => excluirCupom(c, excluir))
        return [
            criarElemento('strong', '', c.codigo),
            `${c.desconto.toLocaleString('pt-BR')}%`,
            formatarDia(c.validade),
            String(c.usos),
            situacaoCupom(c),
            acoes(editar, excluir)
        ]
    })

    listaCupons.appendChild(
        criarTabela(
            [
                { titulo: 'Código' },
                { titulo: 'Desconto', classe: 'admin-numero' },
                { titulo: 'Válido até' },
                { titulo: 'Usos restantes', classe: 'admin-numero' },
                { titulo: 'Situação' },
                { titulo: 'Ações', classe: 'admin-col-acoes' }
            ],
            linhas
        )
    )
}

async function excluirCupom(cupom, botao) {
    botao.disabled = true
    avisoCupons.hidden = true
    try {
        await api(`/cupons/${cupom.codCupom}`, { method: 'DELETE' })
        avisar(avisoCupons, `Cupom ${cupom.codigo} excluído. Pedidos que já usaram continuam com o desconto.`, 'sucesso')
        await recarregar('cupons')
    } catch (err) {
        if (err.message === 'Sessão expirada') return
        avisar(avisoCupons, err.message)
        botao.disabled = false
    }
}

function abrirFormCupom(cupom = null) {
    avisoCupons.hidden = true
    btnNovoCupom.hidden = true

    const codigo = campo('Código', 'codigo', { valor: cupom?.codigo, maxLength: 50, placeholder: 'NATAL10', autocomplete: 'off' })
    const inputCodigo = codigo.querySelector('input')
    inputCodigo.addEventListener('input', () => (inputCodigo.value = inputCodigo.value.toUpperCase().replace(/\s/g, '')))

    abrirFormulario(lugarFormCupom, {
        titulo: cupom ? `Editar ${cupom.codigo}` : 'Novo cupom',
        campos: [
            codigo,
            campo('Desconto (%)', 'desconto', { valor: cupom?.desconto, tipo: 'number', min: '0.01', max: '100', step: '0.01', inputMode: 'decimal' }),
            campo('Válido até', 'validade', { valor: cupom ? paraInputData(cupom.validade) : '', tipo: 'date' }),
            campo('Usos restantes', 'usos', { valor: cupom?.usos ?? 100, tipo: 'number', min: '0', step: '1', inputMode: 'numeric' })
        ],
        extras: [campoMarcar('Ativo', 'ativo', cupom ? cupom.ativo : true)],
        aoFechar: () => (btnNovoCupom.hidden = false),
        salvar: async (form) => {
            const f = form.elements
            const corpo = {
                codigo: f.codigo.value.trim(),
                desconto: Number(f.desconto.value),
                validade: f.validade.value, // "2026-12-31": o backend considera até 23:59 desse dia
                usos: Number(f.usos.value),
                ativo: f.ativo.checked
            }
            if (cupom) {
                await api(`/cupons/${cupom.codCupom}`, { method: 'PUT', body: corpo })
            } else {
                await api('/cupons', { method: 'POST', body: corpo })
            }
            avisar(avisoCupons, cupom ? `Cupom ${corpo.codigo.toUpperCase()} atualizado.` : `Cupom ${corpo.codigo.toUpperCase()} criado.`, 'sucesso')
            await recarregar('cupons')
        }
    })
}

// ================= início =================

async function iniciar() {
    let usuario
    try {
        usuario = await api('/usuarios/me')
    } catch (err) {
        if (err.message !== 'Sessão expirada') carregando.textContent = 'Não foi possível conferir o acesso. Tente de novo.'
        return
    }

    // logado, mas não é admin: não tem nada para ver aqui
    if (usuario.tipo !== 'admin') {
        window.location.replace('./perfil.html')
        return
    }

    carregando.hidden = true
    pagina.hidden = false
    saudacao.textContent = `Olá, ${usuario.nome}.`
    mostrarExpiracao()
    abrirAba(window.location.hash.slice(1))
}

if (localStorage.getItem('token')) iniciar()
