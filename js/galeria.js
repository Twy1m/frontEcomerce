// Galeria em "mosaico orgânico": fileiras que ocupam a largura toda, com fotos de larguras diferentes.
// As fotos são as antigas do seed (picsum.photos/seed/<chave>), que antes ilustravam os produtos.
// A mesma chave sempre devolve a mesma foto; só variamos o tamanho pedido para ter proporções diferentes.

const CHAVES = [
    'canon-eos-r6-mark-ii', 'sony-alpha-a7-iv', 'fujifilm-x-t5', 'nikon-z50',
    'canon-rf-50mm-f-1-8-stm', 'sony-fe-24-70mm-f-2-8-gm-ii', 'sigma-35mm-f-1-4-dg-dn-art',
    'godox-v1-flash', 'painel-led-aputure-amaran-200d',
    'tripe-manfrotto-befree-advanced', 'cartao-sandisk-extreme-pro-128gb', 'mochila-peak-design-everyday-20l',
    'microfone-rode-videomic-ntg', 'kit-rode-wireless-go-ii'
]

// cada produto tinha a principal + 2 extras (chave, chave-1, chave-2)
const FOTOS = CHAVES.flatMap((chave) => [chave, `${chave}-1`, `${chave}-2`])

// proporções (largura x altura) que se repetem em ciclo: paisagem, retrato, panorâmica, quadrada...
const PROPORCOES = [
    [1600, 900], [900, 1200], [1200, 800], [2000, 800], [1000, 1000],
    [1400, 1000], [800, 1100], [1800, 900], [1200, 900], [900, 1300], [2100, 900]
]

const galeria = document.querySelector('.galeria')
const visor = document.querySelector('.galeria-visor')
const visorImg = visor.querySelector('img')

FOTOS.forEach((chave, i) => {
    const [w, h] = PROPORCOES[i % PROPORCOES.length]

    const item = document.createElement('button')
    item.type = 'button'
    item.className = 'galeria-item'
    // o CSS usa a proporção para decidir quanto cada foto cresce dentro da fileira
    item.style.setProperty('--w', w)
    item.style.setProperty('--h', h)
    item.setAttribute('aria-label', 'Ampliar foto')

    const img = document.createElement('img')
    img.src = `https://picsum.photos/seed/${chave}/${Math.round(w / 2)}/${Math.round(h / 2)}`
    img.alt = ''
    img.loading = 'lazy'
    img.decoding = 'async'
    img.width = w
    img.height = h
    // aparece suavemente quando terminar de carregar
    img.addEventListener('load', () => item.classList.add('carregada'), { once: true })

    item.appendChild(img)
    item.addEventListener('click', () => abrirVisor(chave, w, h))
    galeria.appendChild(item)
})

// ---------- visor em tela cheia ----------
function abrirVisor(chave, w, h) {
    visorImg.src = `https://picsum.photos/seed/${chave}/${w}/${h}`
    visor.showModal()
}

// clicar fora da foto (no fundo) ou na própria foto fecha; Esc já fecha sozinho pelo <dialog>
visor.addEventListener('click', () => visor.close())
visor.addEventListener('close', () => visorImg.removeAttribute('src'))
