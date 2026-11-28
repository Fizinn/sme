// SME - Sistema de Monitoramento de Entregas

let pedidosCache = [];

// ---------- Utilidades ----------

function esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function getSessao() {
    return {
        usuario: localStorage.getItem('sme_usuario'),
        setor: localStorage.getItem('sme_setor')
    };
}

// Faz a chamada à API e devolve os dados (ou null se der erro, já avisando o usuário)
async function chamarApi(url, metodo = 'POST', body) {
    try {
        const res = await fetch(url, {
            method: metodo,
            headers: { 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            alert(data.erro || 'Erro na operação.');
            return null;
        }
        return data;
    } catch (err) {
        console.error('Erro de conexão:', err);
        alert('Não foi possível falar com o servidor. Se estiver no Render, ele pode estar acordando: tente de novo em instantes.');
        return null;
    }
}

// ---------- Login / Logout ----------

async function fazerLogin(event) {
    if (event) event.preventDefault();

    const usuario = document.getElementById('usuario').value.trim();
    const senha = document.getElementById('senha').value;

    if (!usuario || !senha) {
        alert('Informe usuário e senha!');
        return;
    }

    const data = await chamarApi('/api/login', 'POST', { usuario, senha });
    if (!data) return;

    localStorage.setItem('sme_usuario', data.usuario);
    localStorage.setItem('sme_setor', data.setor);
    window.location.href = 'painel.html';
}

function sair() {
    localStorage.removeItem('sme_usuario');
    localStorage.removeItem('sme_setor');
    window.location.href = 'index.html';
}

function fazerLogout() {
    sair();
}

// ---------- Rastreio (tela inicial) ----------

async function rastrearPedido() {
    const input = document.getElementById('codigoRastreio');
    const box = document.getElementById('resultadoRastreio');
    const codigo = input.value.trim().toUpperCase();

    if (!codigo) {
        box.innerHTML = '<div class="resultado-rastreio">Digite o código do pedido.</div>';
        return;
    }

    try {
        const res = await fetch('/api/pedidos');
        const pedidos = await res.json();
        const p = pedidos.find(x => String(x.codigo).toUpperCase() === codigo);

        if (!p) {
            box.innerHTML = '<div class="resultado-rastreio">Pedido não encontrado. Confira o código e tente de novo.</div>';
            return;
        }

        const emTransito = p.status === 'Em Rota' || p.status === 'Entregue';
        box.innerHTML = `
            <div class="resultado-rastreio">
                <p><strong>${esc(p.codigo)}</strong> ${badgeStatus(p.status)}</p>
                <p><strong>Material:</strong> ${esc(p.produto)} (${esc(p.quantidade)} un.)</p>
                <p><strong>Destino:</strong> ${esc(p.endereco)}</p>
                <p><strong>Previsão:</strong> ${esc(p.dataPrevista || 'A definir')}</p>
                ${emTransito ? `<p><strong>Progresso da entrega:</strong> ${esc(p.progresso || 0)}%</p>` : ''}
                ${p.ocorrencia && p.ocorrencia !== 'Normal' && p.status === 'Em Rota' ? `<p><strong>Ocorrência:</strong> ${esc(p.ocorrencia)}</p>` : ''}
            </div>
        `;
    } catch (err) {
        console.error('Erro ao rastrear:', err);
        box.innerHTML = '<div class="resultado-rastreio">Não foi possível consultar agora. Tente novamente.</div>';
    }
}

// ---------- Painel ----------

function badgeStatus(status) {
    const classe = 'status-' + String(status).replace(/\s/g, '');
    return `<span class="badge ${classe}">${esc(status)}</span>`;
}

function iniciarPainel() {
    const { usuario, setor } = getSessao();

    if (!usuario) {
        window.location.href = 'index.html';
        return;
    }

    document.getElementById('infoUsuario').textContent = `👤 ${usuario} (${setor})`;

    if (setor === 'vendas' || setor === 'admin') {
        document.getElementById('areaVendas').classList.remove('oculto');
    }

    carregarPedidos();

    // Atualiza sozinho, mas sem apagar o que a pessoa está digitando na tabela
    setInterval(() => {
        const ativo = document.activeElement;
        const tabela = document.getElementById('tabelaPedidos');
        if (ativo && tabela && tabela.contains(ativo)) return;
        carregarPedidos();
    }, 5000);
}

async function carregarPedidos() {
    const tbody = document.getElementById('tabelaPedidos');
    if (!tbody) return;

    try {
        const res = await fetch('/api/pedidos');
        if (!res.ok) throw new Error('Status ' + res.status);
        const pedidos = await res.json();
        pedidosCache = pedidos;

        atualizarResumo(pedidos);
        renderizarTabela(pedidos);
    } catch (err) {
        console.error('Erro ao carregar pedidos:', err);
    }
}

function atualizarResumo(pedidos) {
    const conta = (...status) => pedidos.filter(p => status.includes(p.status)).length;

    document.getElementById('totalPedidos').textContent = pedidos.length;
    document.getElementById('totalPendentes').textContent = conta('Cadastrado', 'Separado');
    document.getElementById('totalRota').textContent = conta('Em Rota');
    document.getElementById('totalEntregues').textContent = conta('Entregue');
}

function renderizarTabela(pedidos) {
    const { setor } = getSessao();
    const tbody = document.getElementById('tabelaPedidos');

    if (pedidos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#666;">Nenhum pedido cadastrado ainda.</td></tr>';
        return;
    }

    tbody.innerHTML = pedidos.map(p => {
        const saiu = p.status === 'Em Rota' || p.status === 'Entregue';
        const progresso = p.progresso || 0;

        return `
            <tr>
                <td><strong>${esc(p.codigo)}</strong></td>
                <td>${esc(p.cliente)}<br><small>${esc(p.endereco)}</small></td>
                <td>${esc(p.produto)}<br><small>${esc(p.quantidade)} un.</small></td>
                <td>${saiu ? `${esc(p.tipoVeiculo)}<br><small>${esc(p.placa)}</small>` : '-'}</td>
                <td>${saiu ? esc(p.motorista) : '-'}</td>
                <td>
                    ${badgeStatus(p.status)}
                    ${saiu ? `
                        <div style="width:100%; height:8px; background:#eee; border-radius:4px; margin-top:6px; overflow:hidden;">
                            <div style="width:${progresso}%; height:100%; background:#FF6B00;"></div>
                        </div>
                        <small>${progresso}%</small>` : ''}
                    ${p.status === 'Em Rota' && p.ocorrencia && p.ocorrencia !== 'Normal'
                        ? `<br><small style="color:#dc2626; font-weight:bold;">⚠️ ${esc(p.ocorrencia)}</small>` : ''}
                </td>
                <td>${acoesDoPedido(p, setor)}</td>
            </tr>
        `;
    }).join('');
}

function acoesDoPedido(p, setor) {
    const admin = setor === 'admin';
    const btn = 'width:auto; padding:6px 10px; font-size:13px; margin:2px 0;';
    const campo = 'margin:3px 0; padding:6px; font-size:13px;';
    const acoes = [];

    // Estoque separa o material
    if ((setor === 'estoque' || admin) && p.status === 'Cadastrado') {
        acoes.push(`<button style="${btn}" onclick="separarPedido(${p.id})">📦 Separar</button>`);
    }

    // Transporte despacha o veículo
    if ((setor === 'transporte' || admin) && p.status === 'Separado') {
        acoes.push(`
            <select id="veic-${p.id}" style="${campo}">
                <option>Caminhão Médio</option>
                <option>Caminhão Pesado</option>
                <option>Van</option>
                <option>Moto</option>
            </select>
            <input type="text" id="placa-${p.id}" placeholder="Placa" style="${campo}">
            <input type="text" id="mot-${p.id}" placeholder="Motorista" style="${campo}">
            <select id="oc-${p.id}" style="${campo}">
                <option>Normal</option>
                <option>Trânsito Intenso</option>
                <option>Pane Mecânica</option>
            </select>
            <button style="${btn}" onclick="despacharPedido(${p.id})">🚚 Despachar</button>
        `);
    }

    // Transporte acompanha e entrega
    if ((setor === 'transporte' || admin) && p.status === 'Em Rota') {
        const opcoes = ['Normal', 'Trânsito Intenso', 'Pane Mecânica']
            .map(o => `<option ${o === p.ocorrencia ? 'selected' : ''}>${o}</option>`).join('');
        acoes.push(`
            <select id="oc-${p.id}" style="${campo}">${opcoes}</select>
            <button style="${btn}" onclick="atualizarOcorrencia(${p.id})">Atualizar ocorrência</button>
            <button style="${btn} background:#15803d;" onclick="entregarPedido(${p.id})">✅ Entregar</button>
        `);
    }

    // Vendas / admin podem excluir
    if (setor === 'vendas' || admin) {
        acoes.push(`<button style="${btn} background:#dc2626;" onclick="excluirPedido(${p.id})">🗑️ Excluir</button>`);
    }

    return acoes.length ? acoes.join('<br>') : '<small>—</small>';
}

// ---------- Ações dos setores ----------

async function cadastrarPedido() {
    const cliente = document.getElementById('cliente').value.trim();
    const produto = document.getElementById('produto').value.trim();
    const quantidade = Number(document.getElementById('quantidade').value);
    const endereco = document.getElementById('endereco').value.trim();
    const dataPrevista = document.getElementById('dataPrevista').value;

    if (!cliente || !produto || !quantidade || !endereco) {
        alert('Preencha cliente, produto, quantidade e endereço!');
        return;
    }

    const data = await chamarApi('/api/pedidos', 'POST', { cliente, produto, quantidade, endereco, dataPrevista });
    if (!data) return;

    ['cliente', 'produto', 'quantidade', 'endereco', 'dataPrevista'].forEach(id => {
        document.getElementById(id).value = '';
    });

    alert(`Pedido cadastrado! Código: ${data.codigo}`);
    carregarPedidos();
}

async function separarPedido(id) {
    if (await chamarApi(`/api/estoque/${id}`)) carregarPedidos();
}

async function despacharPedido(id) {
    const tipoVeiculo = document.getElementById(`veic-${id}`).value;
    const placa = document.getElementById(`placa-${id}`).value.trim().toUpperCase();
    const motorista = document.getElementById(`mot-${id}`).value.trim();
    const ocorrencia = document.getElementById(`oc-${id}`).value;

    if (!placa || !motorista) {
        alert('Informe a placa e o motorista!');
        return;
    }

    if (await chamarApi(`/api/transporte/${id}`, 'POST', { tipoVeiculo, placa, motorista, ocorrencia })) {
        carregarPedidos();
    }
}

async function atualizarOcorrencia(id) {
    const p = pedidosCache.find(x => x.id === id);
    if (!p) return;

    const ocorrencia = document.getElementById(`oc-${id}`).value;
    const corpo = { tipoVeiculo: p.tipoVeiculo, placa: p.placa, motorista: p.motorista, ocorrencia };

    if (await chamarApi(`/api/transporte/${id}`, 'POST', corpo)) carregarPedidos();
}

async function entregarPedido(id) {
    if (await chamarApi(`/api/entregar/${id}`)) carregarPedidos();
}

// Mantido por compatibilidade com o nome antigo
function marcarEntregue(id) {
    return entregarPedido(id);
}

async function excluirPedido(id) {
    if (!confirm('Tem certeza que deseja excluir este pedido?')) return;
    if (await chamarApi(`/api/pedidos/${id}`, 'DELETE')) carregarPedidos();
}

// ---------- Inicialização ----------

document.addEventListener('DOMContentLoaded', () => {
    // Página do painel
    if (document.getElementById('tabelaPedidos')) {
        iniciarPainel();
    }

    // Tela de login: Enter na senha entra no sistema
    const campoSenha = document.getElementById('senha');
    if (campoSenha) {
        campoSenha.addEventListener('keydown', e => {
            if (e.key === 'Enter') fazerLogin(e);
        });
    }

    // Tela de rastreio: Enter no código consulta
    const campoCodigo = document.getElementById('codigoRastreio');
    if (campoCodigo) {
        campoCodigo.addEventListener('keydown', e => {
            if (e.key === 'Enter') rastrearPedido();
        });
    }
});