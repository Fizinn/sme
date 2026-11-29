// Visual do site: caminhão (vista lateral), cena animada da tela inicial e tela de carregamento.
// As animações ficam no style.css (classes cena-*, car-* e carregando-*).
const Visual = (function () {
    // Caminhão de lado, olhando para a direita. Coordenadas locais: ~260 de largura x ~150 de altura.
    const CAMINHAO = `
        <g class="cam-fumaca" fill="#c9c9c9">
            <circle class="fumaca f1" cx="180" cy="2" r="5"/>
            <circle class="fumaca f2" cx="180" cy="2" r="5"/>
            <circle class="fumaca f3" cx="180" cy="2" r="5"/>
        </g>
        <ellipse cx="128" cy="147" rx="134" ry="6" fill="#000" opacity=".25"/>
        <rect x="2" y="108" width="252" height="12" rx="3" fill="#2b2b2b"/>
        <rect x="0" y="0" width="172" height="110" rx="7" fill="#ffffff" stroke="#d3d3d3" stroke-width="2"/>
        <rect x="1" y="80" width="170" height="14" fill="#FF6B00"/>
        <text x="22" y="50" textLength="62" lengthAdjust="spacingAndGlyphs" font-family="'Segoe UI', Arial, sans-serif" font-size="28" font-weight="800" fill="#1A1A1A">AÇO</text>
        <text x="88" y="50" textLength="62" lengthAdjust="spacingAndGlyphs" font-family="'Segoe UI', Arial, sans-serif" font-size="28" font-weight="800" fill="#FF6B00">TEL</text>
        <text x="86" y="67" text-anchor="middle" font-family="'Segoe UI', Arial, sans-serif" font-size="10.5" font-weight="600" letter-spacing="3.5" fill="#8a8a8a">LOGÍSTICA</text>
        <rect x="178" y="2" width="5" height="26" rx="2" fill="#585858"/>
        <path d="M176 24 H222 Q236 24 244 46 L254 84 Q256 92 256 100 V112 H176 Z" fill="#FF6B00"/>
        <rect x="176" y="24" width="9" height="88" fill="#e05a00"/>
        <path d="M190 34 H219 Q227 34 232 48 L238 68 H190 Z" fill="#d8ecf8"/>
        <path d="M194 38 H214 L210 47 H194 Z" fill="#ffffff" opacity=".55"/>
        <rect x="190" y="74" width="2" height="36" fill="#c75300"/>
        <rect x="197" y="84" width="11" height="3" rx="1.5" fill="#c75300"/>
        <rect x="250" y="88" width="8" height="12" rx="3" fill="#ffe27a"/>
        <rect x="244" y="108" width="17" height="8" rx="3" fill="#1A1A1A"/>
        <circle cx="44" cy="126" r="22" fill="#1b1b1b"/>
        <circle cx="82" cy="126" r="22" fill="#1b1b1b"/>
        <circle cx="214" cy="126" r="22" fill="#1b1b1b"/>
        ${roda(44, 128)}
        ${roda(82, 128)}
        ${roda(214, 128)}
    `;

    function roda(cx, cy) {
        return `
            <circle cx="${cx}" cy="${cy}" r="17" fill="#262626" stroke="#0f0f0f" stroke-width="2"/>
            <g class="roda">
                <circle cx="${cx}" cy="${cy}" r="9.5" fill="#c4c4c4"/>
                <g stroke="#7a7a7a" stroke-width="2.2" stroke-linecap="round">
                    <line x1="${cx - 8}" y1="${cy}" x2="${cx + 8}" y2="${cy}"/>
                    <line x1="${cx}" y1="${cy - 8}" x2="${cx}" y2="${cy + 8}"/>
                    <line x1="${cx - 5.6}" y1="${cy - 5.6}" x2="${cx + 5.6}" y2="${cy + 5.6}"/>
                    <line x1="${cx - 5.6}" y1="${cy + 5.6}" x2="${cx + 5.6}" y2="${cy - 5.6}"/>
                </g>
                <circle cx="${cx}" cy="${cy}" r="3.4" fill="#4a4a4a"/>
            </g>
        `;
    }

    function cenaHero() {
        return `
        <svg viewBox="0 0 640 480" class="cena-svg" role="img" aria-label="Caminhão da AÇOTEL a caminho de uma entrega" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="cena-ceu" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#fff8f0"/>
                    <stop offset="1" stop-color="#ffd3ad"/>
                </linearGradient>
                <radialGradient id="cena-sol">
                    <stop offset="0" stop-color="#ffe2a0"/>
                    <stop offset="1" stop-color="#ff9a3d"/>
                </radialGradient>
                <g id="cena-longe-seg" fill="#f3c9a3">
                    <rect x="10" y="270" width="50" height="62"/>
                    <rect x="60" y="250" width="36" height="82"/>
                    <path d="M110 332 V285 L130 270 V285 L150 270 V285 L170 270 V332 Z"/>
                    <rect x="200" y="232" width="14" height="100"/>
                    <rect x="226" y="276" width="60" height="56"/>
                    <rect x="300" y="256" width="40" height="76"/>
                    <path d="M370 332 V252 H378 V264 H430 V332 Z"/>
                    <rect x="446" y="286" width="46" height="46"/>
                    <rect x="504" y="262" width="34" height="70"/>
                    <rect x="548" y="282" width="70" height="50"/>
                </g>
                <g id="cena-perto-seg" fill="#eaae7d">
                    <rect x="0" y="296" width="70" height="40"/>
                    <rect x="84" y="282" width="46" height="54"/>
                    <rect x="150" y="304" width="80" height="32"/>
                    <rect x="246" y="288" width="54" height="48"/>
                    <rect x="320" y="299" width="70" height="37"/>
                    <rect x="410" y="278" width="44" height="58"/>
                    <rect x="470" y="302" width="90" height="34"/>
                    <rect x="578" y="292" width="62" height="44"/>
                </g>
            </defs>

            <rect width="640" height="480" fill="url(#cena-ceu)"/>

            <circle cx="500" cy="112" r="84" fill="#ffb066" opacity=".22"/>
            <circle cx="500" cy="112" r="46" fill="url(#cena-sol)"/>

            <g class="cena-nuvem nv-a"><g fill="#ffffff" opacity=".92"><ellipse cx="700" cy="72" rx="46" ry="15"/><ellipse cx="676" cy="62" rx="26" ry="14"/><ellipse cx="722" cy="64" rx="24" ry="12"/></g></g>
            <g class="cena-nuvem nv-b"><g fill="#ffffff" opacity=".8"><ellipse cx="660" cy="150" rx="38" ry="12"/><ellipse cx="640" cy="142" rx="20" ry="11"/><ellipse cx="682" cy="143" rx="18" ry="10"/></g></g>
            <g class="cena-nuvem nv-c"><g fill="#ffffff" opacity=".85"><ellipse cx="780" cy="38" rx="34" ry="11"/><ellipse cx="762" cy="31" rx="18" ry="10"/><ellipse cx="800" cy="32" rx="16" ry="9"/></g></g>

            <g class="cena-longe"><use href="#cena-longe-seg"/><use href="#cena-longe-seg" x="640"/></g>
            <g class="cena-perto"><use href="#cena-perto-seg"/><use href="#cena-perto-seg" x="640"/></g>

            <rect y="334" width="640" height="14" fill="#d8c2a4"/>
            <rect y="346" width="640" height="134" fill="#3a3a3c"/>
            <rect y="352" width="640" height="3" fill="#ffffff" opacity=".75"/>
            <line class="cena-faixa" x1="0" y1="434" x2="640" y2="434" stroke="#ffffff" stroke-width="5" stroke-dasharray="40 30" opacity=".85"/>

            <g>
                <rect x="548" y="288" width="72" height="50" fill="#ffffff" stroke="#e3d3c0" stroke-width="2"/>
                <path d="M542 290 L584 262 L626 290 Z" fill="#FF6B00"/>
                <rect x="576" y="306" width="16" height="32" fill="#1A1A1A"/>
                <rect x="556" y="302" width="12" height="12" fill="#cfe6f5"/>
                <rect x="600" y="302" width="12" height="12" fill="#cfe6f5"/>
            </g>
            <g class="cena-pino">
                <path d="M584 252 C576 240 570 234 570 226 A14 14 0 1 1 598 226 C598 234 592 240 584 252 Z" fill="#FF6B00" stroke="#ffffff" stroke-width="2"/>
                <circle cx="584" cy="226" r="5" fill="#ffffff"/>
            </g>

            <g class="cena-vento" stroke="#ffffff" stroke-width="3" stroke-linecap="round">
                <line class="v1" x1="70" y1="376" x2="130" y2="376"/>
                <line class="v2" x1="40" y1="396" x2="120" y2="396"/>
                <line class="v3" x1="86" y1="414" x2="136" y2="414"/>
            </g>

            <g transform="translate(150 244) scale(1.1)">
                <g class="cena-balanco">${CAMINHAO}</g>
            </g>
        </svg>`;
    }

    return { caminhao: CAMINHAO, cenaHero };
})();


// Tela de carregamento: um caminhão chegando ao destino ao longo de uma reta.
const Carregando = {
    _inicio: 0,

    mostrar(texto) {
        this.remover();
        this._inicio = performance.now();

        const tela = document.createElement('div');
        tela.id = 'carregandoTela';
        tela.className = 'carregando';
        tela.setAttribute('role', 'status');
        tela.setAttribute('aria-live', 'polite');
        tela.innerHTML = `
            <div class="carregando-caixa">
                <svg class="carregando-svg" viewBox="0 0 420 160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <line x1="16" y1="124" x2="372" y2="124" stroke="#e2d2c0" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 9"/>
                    <line class="car-rota" x1="16" y1="124" x2="372" y2="124" stroke="#FF6B00" stroke-width="4" stroke-linecap="round" pathLength="1"/>
                    <circle class="car-onda" cx="372" cy="124" r="6" fill="none" stroke="#FF6B00" stroke-width="3"/>
                    <g class="car-pino">
                        <path d="M372 124 C364 111 358 105 358 97 A14 14 0 1 1 386 97 C386 105 380 111 372 124 Z" fill="#FF6B00" stroke="#ffffff" stroke-width="2"/>
                        <circle cx="372" cy="97" r="5" fill="#ffffff"/>
                    </g>
                    <g class="car-truck">${Visual.caminhao}</g>
                </svg>
                <p class="carregando-texto">${texto || 'Carregando'}<span class="carregando-pontos"><i></i><i></i><i></i></span></p>
            </div>
        `;
        document.body.appendChild(tela);
    },

    // Espera até completar um tempo mínimo na tela (pra animação do caminhão chegar ao destino)
    async aguardarMinimo(minMs) {
        const resta = (minMs || 0) - (performance.now() - this._inicio);
        if (resta > 0) await new Promise(r => setTimeout(r, resta));
    },

    async esconder(minMs) {
        await this.aguardarMinimo(minMs);
        const tela = document.getElementById('carregandoTela');
        if (!tela) return;
        tela.classList.add('saindo');
        setTimeout(() => this.remover(), 220);
    },

    remover() {
        const tela = document.getElementById('carregandoTela');
        if (tela) tela.remove();
    }
};