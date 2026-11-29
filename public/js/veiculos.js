// Veículos vistos de cima (para o mapa) + animador que desliza e gira o veículo pela rota.
// Precisa do Leaflet (L) carregado antes.
const Veiculos = (function () {
    function tipoDe(tipo) {
        const t = String(tipo || '').toLowerCase();
        if (t.includes('moto')) return 'moto';
        if (t.includes('van')) return 'van';
        return 'caminhao';
    }

    // Todos os desenhos olham para CIMA (frente do veículo no topo); o animador gira conforme a rota.
    const DESENHOS = {
        caminhao: {
            w: 44, h: 100, largura: 30,
            svg: `
                <rect x="0.5" y="13" width="5" height="13" rx="2" fill="#161616"/>
                <rect x="38.5" y="13" width="5" height="13" rx="2" fill="#161616"/>
                <rect x="0.5" y="64" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="38.5" y="64" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="0.5" y="79" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="38.5" y="79" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="13" y="30" width="18" height="14" fill="#2b2b2b"/>
                <rect x="4" y="40" width="36" height="58" rx="3.5" fill="#f6f6f6" stroke="#b9b9b9"/>
                <g stroke="#dedede" stroke-width="1">
                    <line x1="6" y1="50" x2="38" y2="50"/><line x1="6" y1="60" x2="38" y2="60"/>
                    <line x1="6" y1="70" x2="38" y2="70"/><line x1="6" y1="80" x2="38" y2="80"/>
                    <line x1="6" y1="90" x2="38" y2="90"/>
                </g>
                <rect x="19" y="42" width="6" height="54" fill="#FF6B00"/>
                <rect x="6" y="95.6" width="6" height="2" rx="1" fill="#d62828"/>
                <rect x="32" y="95.6" width="6" height="2" rx="1" fill="#d62828"/>
                <rect x="6" y="3" width="32" height="31" rx="7" fill="#FF6B00"/>
                <path d="M9.5 11 Q22 6.5 34.5 11 L32.5 20 H11.5 Z" fill="#26384a"/>
                <path d="M12 12.2 Q22 9.2 32 12.2 L31.6 14.2 Q22 11.6 12.4 14.2 Z" fill="#ffffff" opacity=".35"/>
                <rect x="9" y="22" width="26" height="10" rx="3" fill="#e05a00"/>
                <rect x="9" y="1.6" width="7" height="3" rx="1.3" fill="#fff3b0"/>
                <rect x="28" y="1.6" width="7" height="3" rx="1.3" fill="#fff3b0"/>
                <rect x="1.5" y="10" width="4.5" height="7" rx="1.8" fill="#161616"/>
                <rect x="38" y="10" width="4.5" height="7" rx="1.8" fill="#161616"/>
            `
        },
        van: {
            w: 38, h: 84, largura: 25,
            svg: `
                <rect x="0.5" y="14" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="32.5" y="14" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="0.5" y="58" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="32.5" y="58" width="5" height="12" rx="2" fill="#161616"/>
                <rect x="4" y="2" width="30" height="80" rx="10" fill="#f6f6f6" stroke="#b9b9b9"/>
                <path d="M6.5 14 Q6.5 3.5 19 3.5 Q31.5 3.5 31.5 14 V24 H6.5 Z" fill="#FF6B00"/>
                <path d="M8.5 25 Q19 21.5 29.5 25 L28 34 H10 Z" fill="#26384a"/>
                <path d="M10.5 26 Q19 23.4 27.5 26 L27.2 27.8 Q19 25.4 10.8 27.8 Z" fill="#ffffff" opacity=".35"/>
                <rect x="7.5" y="37" width="23" height="38" rx="3" fill="#ffffff" stroke="#dcdcdc"/>
                <g stroke="#e6e6e6" stroke-width="1">
                    <line x1="9" y1="46" x2="29" y2="46"/><line x1="9" y1="55" x2="29" y2="55"/><line x1="9" y1="64" x2="29" y2="64"/>
                </g>
                <rect x="17.5" y="39" width="3" height="34" fill="#FF6B00"/>
                <rect x="9" y="76.4" width="20" height="3.4" rx="1.4" fill="#26384a"/>
                <rect x="5.5" y="79.2" width="5" height="2.2" rx="1" fill="#d62828"/>
                <rect x="27.5" y="79.2" width="5" height="2.2" rx="1" fill="#d62828"/>
                <rect x="8" y="2.4" width="6" height="2.6" rx="1.2" fill="#fff3b0"/>
                <rect x="24" y="2.4" width="6" height="2.6" rx="1.2" fill="#fff3b0"/>
                <rect x="1.8" y="24" width="4" height="6.5" rx="1.6" fill="#161616"/>
                <rect x="32.2" y="24" width="4" height="6.5" rx="1.6" fill="#161616"/>
            `
        },
        moto: {
            w: 26, h: 64, largura: 17,
            svg: `
                <rect x="10" y="46" width="6" height="16" rx="3" fill="#161616"/>
                <rect x="10.5" y="2" width="5" height="14" rx="2.5" fill="#161616"/>
                <rect x="12.2" y="12" width="1.6" height="9" fill="#777777"/>
                <rect x="5.5" y="40" width="15" height="13" rx="2.5" fill="#FF6B00" stroke="#c75300"/>
                <rect x="5.5" y="45" width="15" height="2.2" fill="#1A1A1A" opacity=".8"/>
                <path d="M9 19 Q13 15.5 17 19 L18.2 36 Q13 42 7.8 36 Z" fill="#e05a00"/>
                <rect x="2" y="17.5" width="22" height="2.8" rx="1.4" fill="#2b2b2b"/>
                <rect x="0.8" y="16.8" width="3.2" height="4.2" rx="1.5" fill="#161616"/>
                <rect x="22" y="16.8" width="3.2" height="4.2" rx="1.5" fill="#161616"/>
                <path d="M6.5 29 L3.8 20 M19.5 29 L22.2 20" stroke="#1A1A1A" stroke-width="3.2" stroke-linecap="round" fill="none"/>
                <ellipse cx="13" cy="31.5" rx="8" ry="4.8" fill="#1A1A1A"/>
                <circle cx="13" cy="31" r="4.6" fill="#ffffff" stroke="#b5b5b5" stroke-width=".8"/>
                <rect x="12.1" y="26.6" width="1.8" height="8.8" rx=".9" fill="#FF6B00"/>
            `
        }
    };

    function svg(tipo, largura) {
        const d = DESENHOS[tipoDe(tipo)];
        const l = largura || d.largura;
        const a = Math.round((l * d.h) / d.w);
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.w} ${d.h}" width="${l}" height="${a}">${d.svg}</svg>`;
    }

    // Ícone do mapa (Leaflet). A rotação é aplicada no .veic-rot pelo animador.
    function icone(tipo) {
        const d = DESENHOS[tipoDe(tipo)];
        const largura = d.largura;
        const altura = Math.round((largura * d.h) / d.w);
        return L.divIcon({
            html: `<div class="veic-rot" style="width:${largura}px;height:${altura}px;">${svg(tipo, largura)}</div>`,
            className: 'veic-icone',
            iconSize: [largura, altura],
            iconAnchor: [largura / 2, altura / 2]
        });
    }

    // Miniatura para listas e cartões (altura fixa)
    function miniatura(tipo, altura) {
        const d = DESENHOS[tipoDe(tipo)];
        const h = altura || 36;
        const l = Math.round((h * d.w) / d.h);
        return `<span class="veic-mini">${svg(tipo, l)}</span>`;
    }

    // Ponto exato da rota para um progresso (0-100), interpolando entre os vértices
    function pontoNaRota(rota, progresso) {
        if (!rota || rota.length === 0) return null;
        const pos = (Math.max(0, Math.min(100, progresso)) / 100) * (rota.length - 1);
        const i = Math.floor(pos);
        const f = pos - i;
        const a = rota[i];
        const b = rota[Math.min(i + 1, rota.length - 1)];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }

    // Para onde o veículo está olhando (graus, 0 = norte, sentido horário)
    function rumoNaRota(rota, progresso) {
        if (!rota || rota.length < 2) return null;
        const a = pontoNaRota(rota, Math.max(0, progresso - 0.75));
        const b = pontoNaRota(rota, Math.min(100, progresso + 0.75));
        const dLat = b[0] - a[0];
        const dLng = (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180);
        if (dLat === 0 && dLng === 0) return null;
        return ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;
    }

    // Anima um marcador continuamente entre uma consulta e outra ao servidor (sem "pulos")
    function criarAnimador() {
        const est = { marcador: null, rota: [], base: 0, vel: 0, t0: 0, exibido: 0, rumo: null, ultimo: 0 };

        function definirMarcador(marcador, progresso) {
            est.marcador = marcador;
            est.exibido = progresso || 0;
            est.rumo = null;
        }

        function atualizar(rota, progresso, velocidade) {
            est.rota = rota || [];
            est.base = progresso;
            est.vel = velocidade || 0;
            est.t0 = performance.now();
        }

        function quadro(agora) {
            const dt = Math.min((agora - (est.ultimo || agora)) / 1000, 1);
            est.ultimo = agora;

            if (est.marcador && est.rota.length > 0) {
                const decorrido = Math.min((agora - est.t0) / 1000, 4); // não "adivinha" mais que 4s à frente
                const alvo = Math.min(100, est.base + est.vel * decorrido);
                est.exibido += (alvo - est.exibido) * Math.min(1, dt * 3);
                est.marcador.setLatLng(pontoNaRota(est.rota, est.exibido));

                const alvoRumo = rumoNaRota(est.rota, est.exibido);
                if (alvoRumo !== null) {
                    if (est.rumo === null) {
                        est.rumo = alvoRumo;
                    } else {
                        const dif = ((alvoRumo - est.rumo + 540) % 360) - 180; // menor giro
                        est.rumo = (est.rumo + dif * Math.min(1, dt * 6) + 360) % 360;
                    }
                }

                if (est.rumo !== null) {
                    const el = est.marcador.getElement && est.marcador.getElement();
                    const rot = el && el.querySelector('.veic-rot');
                    if (rot) rot.style.transform = `rotate(${est.rumo.toFixed(1)}deg)`;
                }
            }
            requestAnimationFrame(quadro);
        }
        requestAnimationFrame(quadro);

        return { definirMarcador, atualizar };
    }

    return { icone, svg, miniatura, pontoNaRota, rumoNaRota, criarAnimador };
})();