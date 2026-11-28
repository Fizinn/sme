// SME - Sistema de Monitoramento de Entregas
let usuarioLogado = null;
let setorLogado = null;
let mapa = null;
let marcadorCaminhao = null;
let polylineRota = null;

document.addEventListener('DOMContentLoaded', () => {
    const user = localStorage.getItem('sme_usuario');
    const setor = localStorage.getItem('sme_setor');
    if (user) {
        usuarioLogado = user;
        setorLogado = setor;
        carregarPedidos();
    }
});

function fazerLogin(event) {
    if (event) event.preventDefault();

    const inputUser = document.getElementById('login-usuario') || document.getElementById('usuario');
    const inputPass = document.getElementById('login-senha') || document.getElementById('senha');

    if (!inputUser || !inputPass) {
        alert("Erro: Campos de login não encontrados no HTML.");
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
            // Recarrega a página para entrar direto no painel autenticado
            location.reload();
        }
    })
    .catch(err => console.error("Erro no login:", err));
}

function fazerLogout() {
    localStorage.clear();
    location.reload();
}

function carregarPedidos() {
    fetch('/api/pedidos')
        .then(res => res.json())
        .then(pedidos => {
            const tbody = document.getElementById('tabela-pedidos');
            if (!tbody) return;

            tbody.innerHTML = '';
            pedidos.forEach(pedido => {
                tbody.innerHTML += `
                    <tr>
                        <td><strong>${pedido.codigo}</strong></td>
                        <td>${pedido.cliente}<br><small>${pedido.endereco}</small></td>
                        <td>${pedido.produto}</td>
                        <td>${pedido.status}</td>
                        <td>
                            <button class="btn btn-sm btn-success" onclick="marcarEntregue(${pedido.id})">Entregar</button>
                        </td>
                    </tr>
                `;
            });
        })
        .catch(err => console.error("Erro ao carregar pedidos:", err));
}

function marcarEntregue(id) {
    fetch(`/api/entregar/${id}`, { method: 'POST' })
        .then(res => res.json())
        .then(() => carregarPedidos())
        .catch(err => console.error("Erro:", err));
}