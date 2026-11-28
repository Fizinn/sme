// ==========================================
// SME - Sistema de Monitoramento de Entregas
// ==========================================

let usuarioLogado = null;
let setorLogado = null;
let mapa = null;
let marcadorCaminhao = null;
let polylineRota = null;
let intervaloAtualizacao = null;

// Ao carregar a página
document.addEventListener('DOMContentLoaded', () => {
    verificarSessao();
    carregarPedidos();
    
    // Atualiza a tabela e o progresso a cada 5 segundos automaticamente
    intervaloAtualizacao = setInterval(carregarPedidos, 5000);
});

// Gestão de Sessão / Login
function verificarSessao() {
    const user = localStorage.getItem('sme_usuario');
    const setor = localStorage.getItem('sme_setor');
    if (user) {
        usuarioLogado = user;
        setorLogado = setor;
        mostrarPainelSetor(setor);
    }
}

function fazerLogin(event) {
    if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
    }

    const inputUser = document.getElementById('login-usuario') || document.getElementById('usuario');
    const inputPass = document.getElementById('login-senha') || document.getElementById('senha');

    if (!inputUser || !inputPass) {
        alert("Erro: Não foi possível encontrar os campos de utilizador ou senha no HTML.");
        return;
    }

    const usuario = inputUser.value;
    const senha = inputPass.value;

    fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario, senha })
    })
    .then(res => res.json())
    .then(data => {
        if (data.erro) {
            alert(data.erro);
        } else {
            localStorage.setItem('sme_usuario', data.usuario);
            localStorage.setItem('sme_setor', data.setor);
            usuarioLogado = data.usuario;
            setorLogado = data.setor;
            mostrarPainelSetor(data.setor);
            carregarPedidos();
        }
    })
    .catch(err => console.error("Erro no login:", err));
}

function fazerLogout() {
    localStorage.clear();
    location.reload();
}

function mostrarPainelSetor(setor) {
    console.log("Logado no setor:", setor);

    const loginDiv = document.getElementById('secao-login') || document.querySelector('.login-container') || document.getElementById('login-section');
    if (loginDiv) loginDiv.style.display = 'none';

    const appDiv = document.getElementById('secao-app') || document.getElementById('painel-sistema') || document.querySelector('.app-container');
    if (appDiv) {
        appDiv.style.display = 'block';
    } else {
        document.querySelectorAll('.app-content, main, .container').forEach(el => {
            el.style.display = 'block';
        });
    }

    document.querySelectorAll('.setor-restrito').forEach(el => {
        if (!el.classList.contains(`setor-${setor}`) && setor !== 'admin') {
            el.style.display = 'none';
        }
    });
}

// ==========================================
// LÓGICA DE PROGRESSO EM TEMPO REAL
// ==========================================
function calcularProgresso(pedido) {
    if (!pedido.hora_saida || pedido.status !== 'Em Rota') {
        return pedido.status === 'Entregue' ? 100 : (pedido.progresso || 0);
    }

    const tempoSaida = new Date(pedido.hora_saida).getTime();
    const agora = Date.now();
    const duracaoTotalMs = 15 * 60 * 1000;
    
    let progresso = ((agora - tempoSaida) / duracaoTotalMs) * 100;
    
    if (progresso >= 100) {
        return 100;
    }
    
    return Math.floor(progresso);
}

// ==========================================
// CORREÇÃO DE COORDENADAS (Guarapari vs Vitória)
// ==========================================
function obterCoordenadasDestino(endereco) {
    if (endereco && endereco.toLowerCase().includes('guarapari')) {
        return [-20.655, -40.485];
    }
    return [-20.315, -40.312];
}

// Carregar Pedidos do Servidor
function carregarPedidos() {
    fetch('/api/pedidos')
        .then(res => res.json())
        .then(pedidos => {
            renderizarTabela(pedidos);
        })
        .catch(err => console.error("Erro ao carregar pedidos:", err));
}

function renderizarTabela(pedidos) {
    const tbody = document.getElementById('tabela-pedidos');
    if (!tbody) return;

    tbody.innerHTML = '';
    pedidos.forEach(pedido => {
        const progressoAtual = calcularProgresso(pedido);

        tbody.innerHTML += `
            <tr>
                <td><strong>${pedido.codigo}</strong></td>
                <td>${pedido.cliente}<br><small class="text-muted">${pedido.endereco}</small></td>
                <td>${pedido.produto} (${pedido.quantidade || 1} un.)</td>
                <td>${pedido.tipoVeiculo || 'Caminhão Médio'}<br><small>${pedido.placa || 'ABC-1D23'}</small></td>
                <td>${pedido.motorista || 'Roberto Silva'}</td>
                <td>
                    <span class="badge ${pedido.status === 'Entregue' ? 'bg-success' : (pedido.status === 'Em Rota' ? 'bg-warning text-dark' : 'bg-secondary')}">
                        ${pedido.status} ${pedido.status === 'Em Rota' ? `(${progressoAtual}%)` : ''}
                    </span>
                </td>
                <td>
                    <button class="btn btn-sm btn-info" onclick='abrirMapaParaPedido(${JSON.stringify(pedido)})'>🗺️ Ver Mapa</button>
                    ${setorLogado === 'admin' || setorLogado === 'transporte' ? `<button class="btn btn-sm btn-success" onclick="marcarEntregue(${pedido.id})">✔️ Entregar</button>` : ''}
                    ${setorLogado === 'admin' ? `<button class="btn btn-sm btn-danger" onclick="excluirPedido(${pedido.id})">🗑️</button>` : ''}
                </td>
            </tr>
        `;
    });
}

// ==========================================
// GESTÃO DO MAPA (Leaflet)
// ==========================================
function abrirMapaParaPedido(pedido) {
    const modalElement = document.getElementById('modalMapa');
    if (!modalElement) return;
    
    const modal = new bootstrap.Modal(modalElement);
    modal.show();

    setTimeout(() => {
        if (!mapa) {
            mapa = L.map('map').setView([-20.315, -40.312], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(mapa);
        } else {
            mapa.invalidateSize();
        }

        const coordsDestino = obterCoordenadasDestino(pedido.endereco);
        const coordsOrigem = [-20.319, -40.334];

        const progresso = calcularProgresso(pedido) / 100;
        const latAtual = coordsOrigem[0] + (coordsDestino[0] - coordsOrigem[0]) * progresso;
        const lngAtual = coordsOrigem[1] + (coordsDestino[1] - coordsOrigem[1]) * progresso;

        if (marcadorCaminhao) mapa.removeLayer(marcadorCaminhao);
        if (polylineRota) mapa.removeLayer(polylineRota);

        polylineRota = L.polyline([coordsOrigem, coordsDestino], { color: 'orange', weight: 5 }).addTo(mapa);
        mapa.fitBounds(polylineRota.getBounds());

        const iconeCaminhao = L.divIcon({
            html: '🚚',
            className: 'icone-caminhao',
            iconSize: [30, 30]
        });

        marcadorCaminhao = L.marker([latAtual, lngAtual], { icon: iconeCaminhao }).addTo(mapa);
        marcadorCaminhao.bindPopup(`<b>Pedido:</b> ${pedido.codigo}<br><b>Destino:</b> ${pedido.endereco}<br><b>Progresso:</b> ${Math.round(progresso * 100)}%`).openPopup();

    }, 300);
}

function marcarEntregue(id) {
    fetch(`/api/entregar/${id}`, { method: 'POST' })
        .then(res => res.json())
        .then(() => carregarPedidos())
        .catch(err => console.error("Erro ao atualizar entrega:", err));
}

function excluirPedido(id) {
    if (confirm("Tem certeza que deseja excluir este pedido?")) {
        fetch(`/api/pedidos/${id}`, { method: 'DELETE' })
            .then(res => res.json())
            .then(() => carregarPedidos())
            .catch(err => console.error("Erro ao excluir:", err));
    }
}