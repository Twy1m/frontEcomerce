const API_URL = 'https://backecomerce-production.up.railway.app'

const form = document.querySelector('.form-login')
const aviso = form.querySelector('.login-aviso')
const botao = form.querySelector('.btn-login')

// para onde ir depois de entrar: login.html?voltar=produto.html?id=3 volta pro produto.
// Só aceita caminhos relativos, para ninguém usar o link para mandar o usuário a outro site.
function destinoDepoisDoLogin() {
    const voltar = new URLSearchParams(window.location.search).get('voltar')
    if (voltar && !/^[a-z]+:|^\/\//i.test(voltar)) return voltar
    return './perfil.html'
}

function mostrarAviso(texto) {
    aviso.textContent = texto
    aviso.hidden = false
}

// o link "Criar conta" leva o voltar junto
const voltar = new URLSearchParams(window.location.search).get('voltar')
if (voltar) {
    form.querySelector('.link-troca').href = `./cadastro.html?voltar=${encodeURIComponent(voltar)}`
}

// já está logado: não precisa ver o formulário
if (localStorage.getItem('token')) {
    window.location.replace(destinoDepoisDoLogin())
}

async function postar(rota, corpo) {
    const resposta = await fetch(`${API_URL}${rota}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo)
    })
    const dados = await resposta.json().catch(() => ({}))
    return { ok: resposta.ok, status: resposta.status, dados }
}

function entrar({ token, usuario }) {
    localStorage.setItem('token', token)
    localStorage.setItem('usuario', JSON.stringify(usuario))
    // admin vai para o painel, a não ser que tenha vindo de outra página (?voltar=...)
    const temVoltar = new URLSearchParams(window.location.search).has('voltar')
    window.location.href = usuario.tipo === 'admin' && !temVoltar ? './admin.html' : destinoDepoisDoLogin()
}

form.addEventListener('submit', async (e) => {
    e.preventDefault()
    aviso.hidden = true

    const email = form.elements.email.value.trim()
    const senha = form.elements.senha.value

    if (!email || !senha) {
        mostrarAviso('Informe e-mail e senha.')
        return
    }

    botao.disabled = true
    botao.textContent = 'Entrando...'

    try {
        const { ok, dados } = await postar('/auth/login', { email, senha })

        if (!ok) {
            // ex.: "E-mail ou senha inválidos", "Muitas tentativas de login..."
            mostrarAviso(dados.message || 'Não foi possível entrar.')
            return
        }

        entrar(dados)
    } catch (err) {
        console.error(err)
        mostrarAviso('Não foi possível conectar ao servidor.')
    } finally {
        botao.disabled = false
        botao.textContent = 'Entrar'
    }
})
