document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("tabelaPedidos")) {
        carregarDadosUsuario();
        carregarPedidos();
    }
});

async function fazerLogin() {
    const usuario = document.getElementById("usuario").value.trim();
    const senha = document.getElementById("senha").value.trim();

    if (!usuario || !senha) {
        alert("Preencha o usuário e a senha!");
        return;
    }

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario, senha })
        });
        const data = await res.json();
        if (res.ok) {
            localStorage.setItem("usuario", data.usuario);
            localStorage.setItem("setor", data.setor);
            window.location.href = "painel.html";
        } else {
            alert(data.erro || "Usuário ou senha incorretos!");
        }
    } catch (e) {
        alert("Erro ao conectar com o servidor.");
    }
}

async function rastrearPedido() {
    const codigoInput = document.getElementById("codigoRastreio").value.trim().toUpperCase();
    const resultadoDiv = document.getElementById("resultadoRastreio");

    if (!codigoInput) {
        alert("Digite o código de rastreio.");
        return;
    }

    const res = await fetch('/api/pedidos');
    const pedidos = await res.json();
    const pedido = pedidos.find(p => p.codigo.toUpperCase() === codigoInput);

    if (!pedido) {
        resultadoDiv.innerHTML = `<p style="color: #dc2626; margin-top: 15px; font-weight: bold;">❌ Código não encontrado.</p>`;
        return;
    }

    resultadoDiv.innerHTML = `
        <div style="margin-top: 15px; padding: 15px; background: #FFF3E8; border-left: 5px solid #FF6B00; border-radius: 5px; text-align: left;">
            <h3 style="color: #1A1A1A; margin-bottom: 5px;">Pedido: ${pedido.codigo}</h3>
            <p><strong>Cliente:</strong> ${pedido.cliente}</p>
            <p><strong>Material:</strong> ${pedido.produto} (${pedido.quantidade} un.)</p>
            <p><strong>Status:</strong> <span style="color: #FF6B00; font-weight: bold;">${pedido.status} (${pedido.progresso || 0}%)</span></p>
            <p><strong>Veículo:</strong> ${pedido.tipoVeiculo} (${pedido.placa}) - ${pedido.motorista}</p>
        </div>
    `;
}

function carregarDadosUsuario() {
    const usuario = localStorage.getItem("usuario") || "admin";
    const setor = localStorage.getItem("setor") || "admin";
    const infoUsuario = document.getElementById("infoUsuario");
    if (infoUsuario) infoUsuario.innerText = `Logado como: ${usuario} (${setor.toUpperCase()})`;

    if (setor === 'vendas' || setor === 'admin') {
        const areaVendas = document.getElementById("areaVendas");
        if (areaVendas) areaVendas.classList.remove("oculto");
    }
}

async function cadastrarPedido() {
    const cliente = document.getElementById("cliente").value;
    const produto = document.getElementById("produto").value;
    const quantidade = document.getElementById("quantidade").value;
    const endereco = document.getElementById("endereco").value;
    const dataPrevista = document.getElementById("dataPrevista").value;

    if (!cliente || !produto || !quantidade || !endereco || !dataPrevista) {
        alert("Preencha todos os campos!");
        return;
    }

    const res = await fetch('/api/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cliente, produto, quantidade, endereco, dataPrevista })
    });

    const data = await res.json();
    if (res.ok) {
        alert(`Pedido ${data.codigo} cadastrado com sucesso!`);
        location.reload();
    } else {
        alert("Erro ao cadastrar.");
    }
}

async function carregarPedidos() {
    const res = await fetch('/api/pedidos');
    const pedidos = await res.json();
    
    document.getElementById("totalPedidos").innerText = pedidos.length;
    document.getElementById("totalPendentes").innerText = pedidos.filter(p => p.status === 'Cadastrado').length;
    document.getElementById("totalRota").innerText = pedidos.filter(p => p.status === 'Em Rota').length;
    document.getElementById("totalEntregues").innerText = pedidos.filter(p => p.status === 'Entregue').length;

    const tbody = document.getElementById("tabelaPedidos");
    if (!tbody) return;
    tbody.innerHTML = '';

    const setor = localStorage.getItem("setor") || "admin";

    pedidos.forEach(p => {
        let acoesHtml = '';

        if (setor === 'estoque' || setor === 'admin') {
            if (p.status === 'Cadastrado') {
                acoesHtml += `<button onclick="separarEstoque(${p.id})" style="background:#2563eb; padding:5px 10px; font-size:12px;">Separar no Estoque</button>`;
            }
        }

        if (setor === 'transporte' || setor === 'admin') {
            if (p.status === 'Separado' || p.status === 'Em Rota') {
                acoesHtml += `
                    <div style="margin-top: 5px; display: flex; flex-direction: column; gap: 5px; background: #f9f9f9; padding: 8px; border-radius: 4px; border: 1px solid #ddd;">
                        <small style="font-weight:bold; color:#333;">Despachar Frota:</small>
                        <select id="tipo-${p.id}" style="padding:4px; font-size:12px;">
                            <option value="Caminhão Médio" ${p.tipoVeiculo === 'Caminhão Médio' ? 'selected' : ''}>🚛 Caminhão Médio (ABC-1D23)</option>
                            <option value="Caminhão Pesado" ${p.tipoVeiculo === 'Caminhão Pesado' ? 'selected' : ''}>🚛 Caminhão Pesado (XYZ-9K88)</option>
                            <option value="Caminhão Baú" ${p.tipoVeiculo === 'Caminhão Baú' ? 'selected' : ''}>🚛 Caminhão Baú (DEF-4E56)</option>
                            <option value="Moto Express 1" ${p.tipoVeiculo === 'Moto Express 1' ? 'selected' : ''}>🏍️ Moto Express 1 (MOT-1111)</option>
                        </select>
                        <select id="motorista-${p.id}" style="padding:4px; font-size:12px;">
                            <option value="Roberto Silva" ${p.motorista === 'Roberto Silva' ? 'selected' : ''}>👨‍✈️ Roberto Silva</option>
                            <option value="Carlos Mendes" ${p.motorista === 'Carlos Mendes' ? 'selected' : ''}>👨‍✈️ Carlos Mendes</option>
                            <option value="Ana Souza" ${p.motorista === 'Ana Souza' ? 'selected' : ''}>👩‍✈️ Ana Souza</option>
                        </select>
                        <select id="ocorrencia-${p.id}" style="padding:4px; font-size:12px; border-color: #dc2626;">
                            <option value="Normal" ${p.ocorrencia === 'Normal' ? 'selected' : ''}>🟢 Normal</option>
                            <option value="Trânsito Intenso" ${p.ocorrencia && p.ocorrencia.includes('Trânsito') ? 'selected' : ''}>⚠️ Trânsito Intenso</option>
                            <option value="Pane Mecânica" ${p.ocorrencia && p.ocorrencia.includes('Pane') ? 'selected' : ''}>🛑 Pane Mecânica</option>
                        </select>
                        <button onclick="atualizarTransporte(${p.id})" style="background:#FF6B00; padding:6px; font-size:12px; font-weight:bold;">Salvar & Iniciar Rota</button>
                    </div>
                `;
            }
        }

        if (setor === 'atendimento' || setor === 'admin') {
            if (p.status === 'Em Rota') {
                acoesHtml += `<button onclick="marcarEntregue(${p.id})" style="background:#16a34a; padding:5px 10px; font-size:12px; margin-top:5px; display:block; width:100%;">Confirmar Entrega</button>`;
            }
        }

        if (setor === 'admin' || setor === 'vendas') {
            acoesHtml += `<button onclick="excluirPedido(${p.id})" style="background:#dc2626; padding:5px 10px; font-size:12px; margin-top:5px; display:block; width:100%;">🗑️ Excluir Pedido</button>`;
        }

        tbody.innerHTML += `
            <tr>
                <td><strong>${p.codigo}</strong></td>
                <td>${p.cliente}<br><small style="color:#666;">${p.endereco}</small></td>
                <td>${p.produto} (${p.quantidade} un.)</td>
                <td>${p.tipoVeiculo || '-'}<br><small style="color:#666;">${p.placa || '-'}</small></td>
                <td>${p.motorista || '-'}</td>
                <td>
                    <span style="font-weight:bold; color:${p.status === 'Entregue' ? '#16a34a' : '#FF6B00'}">${p.status} (${p.progresso || 0}%)</span><br>
                    <small style="color:#dc2626;">${p.ocorrencia && p.ocorrencia !== 'Normal' ? '⚠️ ' + p.ocorrencia : ''}</small>
                </td>
                <td>${acoesHtml || '<span style="color:#888;">Sem ações</span>'}</td>
            </tr>
        `;
    });
}

async function separarEstoque(id) {
    await fetch(`/api/estoque/${id}`, { method: 'POST' });
    carregarPedidos();
}

async function atualizarTransporte(id) {
    const tipoVeiculo = document.getElementById(`tipo-${id}`).value;
    const motorista = document.getElementById(`motorista-${id}`).value;
    const ocorrencia = document.getElementById(`ocorrencia-${id}`).value;

    let placa = "ABC-1D23";
    if (tipoVeiculo.includes("Pesado")) placa = "XYZ-9K88";
    if (tipoVeiculo.includes("Baú")) placa = "DEF-4E56";
    if (tipoVeiculo.includes("Moto")) placa = "MOT-1111";

    const res = await fetch(`/api/transporte/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipoVeiculo, placa, motorista, ocorrencia })
    });

    if (res.ok) {
        alert("Transporte atualizado!");
        carregarPedidos();
    }
}

async function marcarEntregue(id) {
    await fetch(`/api/entregar/${id}`, { method: 'POST' });
    carregarPedidos();
}

// Exclusão corrigida via POST garantindo que o servidor apague do banco
async function excluirPedido(id) {
    if (confirm("Tem certeza que deseja excluir este pedido do sistema?")) {
        const res = await fetch(`/api/excluir/${id}`, { method: 'POST' });
        if (res.ok) {
            alert("Pedido excluído com sucesso!");
            carregarPedidos();
        } else {
            alert("Erro ao excluir o pedido.");
        }
    }
}

function sair() {
    localStorage.clear();
    window.location.href = "index.html";
}