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

    // Na tela inicial o erro aparece dentro da janela de login; nas outras, em alerta
    const caixaErro = document.getElementById('erroLogin');
    const mostrarErro = (msg) => {
        if (caixaErro) {
            caixaErro.textContent = msg;
            caixaErro.style.display = 'block';
        } else {
            alert(msg);
        }
    };
    if (caixaErro) caixaErro.style.display = 'none';

    if (!usuario || !senha) {
        mostrarErro('Informe usuário e senha!');
        return;
    }

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario, senha })
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
            mostrarErro(data.erro || 'Não foi possível entrar.');
            return;
        }

        localStorage.setItem('sme_usuario', data.usuario);
        localStorage.setItem('sme_setor', data.setor);
        window.location.href = 'painel.html';
    } catch (err) {
        console.error('Erro no login:', err);
        mostrarErro('Não foi possível falar com o servidor. Se estiver no Render, ele pode estar acordando: tente de novo em instantes.');
    }
}

function sair() {
    localStorage.removeItem('sme_usuario');
    localStorage.removeItem('sme_setor');
    window.location.href = 'index.html';
}

function fazerLogout() {
    sair();
}

// ---------- Rastreio do cliente (tela inicial) ----------
// Confere se o código existe e abre a página de rastreamento com o mapa.

async function rastrearPedido() {
    const input = document.getElementById('codigoRastreio');
    const box = document.getElementById('resultadoRastreio');
    const codigo = input.value.trim().toUpperCase();
    const aviso = (msg) => { box.innerHTML = `<div class="resultado-rastreio">${msg}</div>`; };

    box.innerHTML = '';
    if (!codigo) {
        aviso('Digite o código do pedido.');
        return;
    }

    // Tela de carregamento: caminhão chegando ao destino
    Carregando.mostrar('Localizando seu pedido');

    try {
        const res = await fetch('/api/rastreio/' + encodeURIComponent(codigo));

        if (res.status === 404) {
            await Carregando.esconder(1500);
            aviso('Pedido não encontrado. Confira o código e tente de novo.');
            return;
        }
        if (!res.ok) throw new Error('Status ' + res.status);

        // Deixa o caminhão terminar de chegar antes de abrir o mapa
        await Carregando.aguardarMinimo(2000);
        window.location.href = 'rastreio.html?codigo=' + encodeURIComponent(codigo);
    } catch (err) {
        console.error('Erro ao rastrear:', err);
        await Carregando.esconder(800);
        aviso('Não foi possível consultar agora. Tente novamente em instantes.');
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
    if (setor === 'transporte' || setor === 'admin') {
        document.getElementById('areaFrota').classList.remove('oculto');
    }
    if (setor === 'admin') {
        document.getElementById('formFrota').classList.remove('oculto');
    }

    atualizarTudo();

    // Atualiza sozinho, mas sem apagar o que a pessoa está mexendo na tabela
    setInterval(() => {
        const ativo = document.activeElement;
        const tabela = document.getElementById('tabelaPedidos');
        if (ativo && tabela && tabela.contains(ativo)) return;
        atualizarTudo();
    }, 5000);
}

function atualizarTudo() {
    carregarPedidos();
    carregarFrota();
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

    // Quantas entregas cada viagem tem (pra avisar quando o veículo é compartilhado)
    const entregasPorViagem = {};
    pedidos.forEach(p => {
        if (p.viagemId) entregasPorViagem[p.viagemId] = (entregasPorViagem[p.viagemId] || 0) + 1;
    });

    tbody.innerHTML = pedidos.map(p => {
        const saiu = p.status === 'Em Rota' || p.status === 'Entregue';
        const progresso = p.progresso || 0;
        const compartilhada = p.viagemId && entregasPorViagem[p.viagemId] > 1;

        return `
            <tr>
                <td><strong>${esc(p.codigo)}</strong></td>
                <td>${esc(p.cliente)}<br><small>${esc(p.endereco)}</small>${rotuloLocal(p)}</td>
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
                    ${compartilhada ? `<br><small style="color:#004085;">🔗 Viagem compartilhada (${entregasPorViagem[p.viagemId]} entregas)</small>` : ''}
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

    // Transporte despacha (escolhe o veículo da frota e vê quem está no mesmo caminho)
    if ((setor === 'transporte' || admin) && p.status === 'Separado') {
        acoes.push(`<button style="${btn}" onclick="abrirDespacho(${p.id})">🚚 Despachar</button>`);
    }

    // Transporte acompanha: ocorrência da viagem e entrega manual
    if ((setor === 'transporte' || admin) && p.status === 'Em Rota') {
        if (p.viagemId) {
            const opcoes = ['Normal', 'Trânsito Intenso', 'Pane Mecânica']
                .map(o => `<option ${o === p.ocorrencia ? 'selected' : ''}>${o}</option>`).join('');
            acoes.push(`
                <select id="oc-${p.id}" style="${campo}" title="Vale para toda a viagem">${opcoes}</select>
                <button style="${btn}" onclick="atualizarOcorrencia(${p.id})">Atualizar ocorrência</button>
            `);
        }
        acoes.push(`<button style="${btn} background:#15803d;" onclick="entregarPedido(${p.id})">✅ Entregar</button>`);
    }

    // Vendas / admin podem excluir
    if (setor === 'vendas' || admin) {
        acoes.push(`<button style="${btn} background:#dc2626;" onclick="excluirPedido(${p.id})">🗑️ Excluir</button>`);
    }

    return acoes.length ? acoes.join('<br>') : '<small>—</small>';
}

// ---------- Ações dos setores ----------

// ---------- Cadastro do pedido: CEP primeiro, depois o resto do endereço ----------

let cepConsultado = '';

function rotuloLocal(p) {
    if (p.lat == null || p.lng == null) {
        if (p.precisao === 'pendente') return '<br><small style="color:#666;">Localizando no mapa...</small>';
        return '<br><small style="color:#dc2626; font-weight:bold;">Endereço não localizado no mapa</small>';
    }
    const aviso = {
        rua: 'Ponto aproximado (rua)',
        cep: 'Ponto aproximado (região do CEP)',
        cidade: 'Ponto aproximado (só a cidade)'
    }[p.precisao];
    return aviso ? `<br><small style="color:#b45309;">${aviso}</small>` : '';
}

function formatarCepCampo(valor) {
    const d = String(valor).replace(/\D/g, '').slice(0, 8);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

function definirStatusCep(texto, cor) {
    const el = document.getElementById('cepStatus');
    if (!el) return;
    el.textContent = texto;
    el.style.color = cor || '#666';
}

// Preenche rua/bairro/cidade/UF. Cidade e UF sempre vêm do CEP (travados); rua e bairro só ficam
// livres quando o CEP não traz esses dados (cidades pequenas têm um CEP só) ou se a consulta falhar.
function preencherEndereco(dados, liberarTudo) {
    const campos = { rua: dados.rua || '', bairro: dados.bairro || '', cidade: dados.cidade || '', uf: dados.uf || '' };
    Object.keys(campos).forEach(id => {
        const el = document.getElementById(id);
        el.value = campos[id];
        const travar = !liberarTudo && (id === 'cidade' || id === 'uf' || campos[id] !== '');
        el.readOnly = travar;
    });
}

function limparEndereco() {
    preencherEndereco({}, false);
    ['rua', 'bairro', 'cidade', 'uf'].forEach(id => { document.getElementById(id).readOnly = true; });
}

async function consultarProvedorCep(nome, url, converter) {
    try {
        const res = await fetch(url);
        if (res.status === 404 || res.status === 400) return { situacao: 'naoEncontrado', nome };
        if (!res.ok) return { situacao: 'falhou', nome, motivo: 'erro ' + res.status };
        const dados = converter(await res.json());
        return dados ? { situacao: 'ok', nome, dados } : { situacao: 'naoEncontrado', nome };
    } catch (err) {
        return { situacao: 'falhou', nome, motivo: err.message };
    }
}

// Tenta três serviços de CEP, um depois do outro, até algum conhecer o CEP
async function consultarCepNaInternet(digitos) {
    const provedores = [
        ['ViaCEP', `https://viacep.com.br/ws/${digitos}/json/`,
            j => (j.erro ? null : { rua: j.logradouro, bairro: j.bairro, cidade: j.localidade, uf: j.uf })],
        ['BrasilAPI', `https://brasilapi.com.br/api/cep/v2/${digitos}`,
            j => (j.city ? { rua: j.street, bairro: j.neighborhood, cidade: j.city, uf: j.state } : null)],
        ['AwesomeAPI', `https://cep.awesomeapi.com.br/json/${digitos}`,
            j => (j.city ? { rua: j.address, bairro: j.district, cidade: j.city, uf: j.state } : null)]
    ];

    const falhas = [];
    for (const [nome, url, converter] of provedores) {
        const r = await consultarProvedorCep(nome, url, converter);
        if (r.situacao === 'ok') return { situacao: 'ok', fonte: nome, ...r.dados };
        if (r.situacao === 'falhou') falhas.push(`${nome} (${r.motivo})`);
    }
    // Se TODOS falharam por conexão, não dá pra dizer que o CEP não existe
    return { situacao: falhas.length === provedores.length ? 'semConexao' : 'naoEncontrado', falhas };
}

async function buscarCep() {
    const campo = document.getElementById('cep');
    const digitos = campo.value.replace(/\D/g, '');

    if (digitos.length !== 8) {
        cepConsultado = '';
        limparEndereco();
        definirStatusCep('Digite o CEP: a rua, o bairro e a cidade são preenchidos sozinhos.');
        return;
    }
    if (digitos === cepConsultado) return;
    cepConsultado = digitos;

    definirStatusCep('Buscando CEP...');
    const resultado = await consultarCepNaInternet(digitos);
    if (digitos !== cepConsultado) return; // a pessoa mudou o CEP enquanto consultava

    if (resultado.situacao === 'semConexao') {
        cepConsultado = ''; // deixa tentar de novo se a pessoa digitar o CEP outra vez
        preencherEndereco({}, true);
        definirStatusCep(`Não consegui consultar o CEP agora (${resultado.falhas.join('; ')}). Preencha rua, bairro, cidade e UF à mão.`, '#b45309');
        return;
    }
    if (resultado.situacao === 'naoEncontrado') {
        preencherEndereco({}, true);
        definirStatusCep('Esse CEP não está nas bases de CEP consultadas (pode ser um CEP novo). Preencha rua, bairro, cidade e UF à mão.', '#b45309');
        document.getElementById('rua').focus();
        return;
    }

    preencherEndereco(resultado, false);
    const semRua = !resultado.rua;
    definirStatusCep(
        `CEP encontrado: ${resultado.cidade} - ${resultado.uf}.` + (semRua ? ' Esse CEP não traz a rua: digite a rua e o bairro.' : ''),
        semRua ? '#b45309' : '#15803d'
    );
    document.getElementById(semRua ? 'rua' : 'numero').focus();
}

async function cadastrarPedido() {
    const valor = (id) => document.getElementById(id).value.trim();
    const cliente = valor('cliente');
    const produto = valor('produto');
    const quantidade = Number(valor('quantidade'));
    const cep = valor('cep').replace(/\D/g, '');
    const numero = valor('numero');
    const nomeLocal = valor('nomeLocal');
    const rua = valor('rua');
    const bairro = valor('bairro');
    const cidade = valor('cidade');
    const uf = valor('uf').toUpperCase();
    const dataPrevista = valor('dataPrevista');

    if (!cliente || !produto || !quantidade) {
        alert('Preencha cliente, produto e quantidade!');
        return;
    }
    if (cep.length !== 8) {
        alert('Digite o CEP com 8 números.');
        return;
    }
    if (!cidade || !uf) {
        alert('A cidade ainda não foi preenchida. Confira o CEP.');
        return;
    }
    if (!rua || !numero) {
        alert('Informe a rua e o número (ou S/N).');
        return;
    }

    const data = await chamarApi('/api/pedidos', 'POST', {
        cliente, produto, quantidade, dataPrevista, cep, rua, numero, bairro, cidade, uf, nomeLocal
    });
    if (!data) return;

    ['cliente', 'produto', 'quantidade', 'cep', 'numero', 'nomeLocal', 'dataPrevista'].forEach(id => {
        document.getElementById(id).value = '';
    });
    cepConsultado = '';
    limparEndereco();
    definirStatusCep('Digite o CEP: a rua, o bairro e a cidade são preenchidos sozinhos.');

    alert(`Pedido cadastrado! Código: ${data.codigo}\n${data.endereco}\n\nA localização no mapa está sendo confirmada. Em alguns segundos aparece na tabela se o ponto é exato ou aproximado.`);
    atualizarTudo();
    // Confere de novo logo em seguida, sem esperar o ciclo de 5 segundos
    setTimeout(atualizarTudo, 4000);
    setTimeout(atualizarTudo, 9000);
}

async function separarPedido(id) {
    if (await chamarApi(`/api/estoque/${id}`)) atualizarTudo();
}

async function atualizarOcorrencia(pedidoId) {
    const p = pedidosCache.find(x => x.id === pedidoId);
    if (!p || !p.viagemId) return;

    const ocorrencia = document.getElementById(`oc-${pedidoId}`).value;
    if (await chamarApi(`/api/viagens/${p.viagemId}/ocorrencia`, 'POST', { ocorrencia })) atualizarTudo();
}

async function entregarPedido(id) {
    if (await chamarApi(`/api/entregar/${id}`)) atualizarTudo();
}

async function excluirPedido(id) {
    if (!confirm('Tem certeza que deseja excluir este pedido?')) return;
    if (await chamarApi(`/api/pedidos/${id}`, 'DELETE')) atualizarTudo();
}

// ---------- Despacho (escolher veículo + pedidos no mesmo caminho) ----------

function abrirDespacho(pedidoId) {
    const p = pedidosCache.find(x => x.id === pedidoId);
    if (!p) return;

    fecharDespacho();

    const fundo = document.createElement('div');
    fundo.id = 'modalDespacho';
    fundo.className = 'modal-fundo';
    fundo.innerHTML = `
        <div class="modal-caixa">
            <h2>🚚 Despachar ${esc(p.codigo)}</h2>
            <p><strong>${esc(p.cliente)}</strong><br><small>${esc(p.endereco)}</small></p>

            <label for="despVeiculo" style="display:block; margin-top:15px; font-weight:bold;">Veículo e motorista</label>
            <select id="despVeiculo"><option value="">Carregando frota...</option></select>

            <div id="despSugestoes" class="sugestoes-box">🔎 Procurando pedidos no mesmo caminho...</div>

            <div class="modal-botoes">
                <button class="btn-secundario" onclick="fecharDespacho()">Cancelar</button>
                <button id="btnConfirmarDespacho" onclick="confirmarDespacho(${p.id})">Confirmar despacho</button>
            </div>
        </div>
    `;
    fundo.addEventListener('click', e => { if (e.target === fundo) fecharDespacho(); });
    document.body.appendChild(fundo);

    carregarVeiculosDespacho();
    carregarSugestoes(p.id);
}

function fecharDespacho() {
    const modal = document.getElementById('modalDespacho');
    if (modal) modal.remove();
}

async function carregarVeiculosDespacho() {
    try {
        const res = await fetch('/api/veiculos');
        const veiculos = await res.json();
        const select = document.getElementById('despVeiculo');
        if (!select) return;

        const livres = veiculos.filter(v => !v.emRota);

        if (livres.length === 0) {
            select.innerHTML = '<option value="">Nenhum veículo disponível agora</option>';
            const botao = document.getElementById('btnConfirmarDespacho');
            if (botao) botao.disabled = true;
            return;
        }

        select.innerHTML = veiculos.map(v => `
            <option value="${esc(v.placa)}" ${v.emRota ? 'disabled' : ''}>
                ${esc(v.placa)} — ${esc(v.tipo)} — ${esc(v.motorista)}${v.emRota ? ' (em rota)' : ''}
            </option>
        `).join('');

        // Seleciona o primeiro livre
        select.value = livres[0].placa;
    } catch (err) {
        console.error('Erro ao carregar frota:', err);
        const select = document.getElementById('despVeiculo');
        if (select) select.innerHTML = '<option value="">Erro ao carregar a frota</option>';
    }
}

async function carregarSugestoes(pedidoId) {
    try {
        const res = await fetch(`/api/sugestoes/${pedidoId}`);
        const sugestoes = await res.json();
        const box = document.getElementById('despSugestoes');
        if (!box) return;

        if (!Array.isArray(sugestoes) || sugestoes.length === 0) {
            box.innerHTML = 'Nenhum outro pedido separado está no caminho deste destino. O veículo vai só com este pedido.';
            return;
        }

        box.innerHTML = `
            <strong>💡 Estes pedidos já separados estão no mesmo caminho.</strong><br>
            <small>Marque para levar tudo no mesmo veículo e economizar uma viagem:</small>
            ${sugestoes.map(s => `
                <label class="sugestao">
                    <input type="checkbox" class="chk-sugestao" value="${s.id}" checked>
                    <strong>${esc(s.codigo)}</strong> — ${esc(s.cliente)}<br>
                    <small>${esc(s.endereco)} · a ${s.distanciaKm} km da rota</small>
                </label>
            `).join('')}
        `;
    } catch (err) {
        console.error('Erro ao buscar sugestões:', err);
        const box = document.getElementById('despSugestoes');
        if (box) box.innerHTML = 'Não foi possível verificar pedidos no mesmo caminho agora.';
    }
}

async function confirmarDespacho(pedidoId) {
    const select = document.getElementById('despVeiculo');
    const placa = select ? select.value : '';

    if (!placa) {
        alert('Escolha um veículo disponível!');
        return;
    }

    const extras = [...document.querySelectorAll('.chk-sugestao:checked')].map(c => Number(c.value));
    const botao = document.getElementById('btnConfirmarDespacho');
    botao.disabled = true;
    botao.textContent = 'Despachando...';

    const data = await chamarApi('/api/viagens', 'POST', { pedidoIds: [pedidoId, ...extras], placa });

    if (!data) {
        botao.disabled = false;
        botao.textContent = 'Confirmar despacho';
        return;
    }

    fecharDespacho();
    alert(`Veículo ${placa} saiu com ${data.entregas} entrega(s)!`);
    atualizarTudo();
}

// ---------- Frota ----------

async function carregarFrota() {
    const area = document.getElementById('areaFrota');
    const corpo = document.getElementById('tabelaFrota');
    if (!area || !corpo || area.classList.contains('oculto')) return;

    try {
        const res = await fetch('/api/veiculos');
        if (!res.ok) throw new Error('Status ' + res.status);
        const veiculos = await res.json();
        const admin = getSessao().setor === 'admin';

        if (veiculos.length === 0) {
            corpo.innerHTML = '<tr><td colspan="5" style="text-align:center; color:#666;">Nenhum veículo cadastrado.</td></tr>';
            return;
        }

        corpo.innerHTML = veiculos.map(v => `
            <tr>
                <td><strong>${esc(v.placa)}</strong></td>
                <td>${esc(v.tipo)}</td>
                <td>${esc(v.motorista)}</td>
                <td>${v.emRota
                    ? '<span class="badge status-EmRota">Em rota</span>'
                    : '<span class="badge status-Entregue">Disponível</span>'}</td>
                <td>${admin && !v.emRota
                    ? `<button style="width:auto; padding:6px 10px; font-size:13px; background:#dc2626;" onclick="excluirVeiculo(${v.id})">🗑️ Remover</button>`
                    : '<small>—</small>'}</td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Erro ao carregar frota:', err);
    }
}

async function cadastrarVeiculo() {
    const placa = document.getElementById('fvPlaca').value.trim();
    const tipo = document.getElementById('fvTipo').value;
    const motorista = document.getElementById('fvMotorista').value.trim();

    if (!placa || !motorista) {
        alert('Informe a placa e o motorista!');
        return;
    }

    if (await chamarApi('/api/veiculos', 'POST', { placa, tipo, motorista })) {
        document.getElementById('fvPlaca').value = '';
        document.getElementById('fvMotorista').value = '';
        carregarFrota();
    }
}

async function excluirVeiculo(id) {
    if (!confirm('Remover este veículo da frota?')) return;
    if (await chamarApi(`/api/veiculos/${id}`, 'DELETE')) carregarFrota();
}

// ---------- Inicialização ----------

document.addEventListener('DOMContentLoaded', () => {
    // Página do painel
    if (document.getElementById('tabelaPedidos')) {
        iniciarPainel();
    }

    // Formulário de pedido: máscara e busca automática do CEP
    const campoCep = document.getElementById('cep');
    if (campoCep) {
        campoCep.addEventListener('input', () => {
            campoCep.value = formatarCepCampo(campoCep.value);
            buscarCep();
        });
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