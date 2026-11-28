const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Configurações ----------
const BASE_ACOTEL = [-20.3385, -40.2925];     // Centro de Distribuição AÇOTEL
const DESTINO_PADRAO = [-20.3155, -40.3128];  // usado se o endereço não for achado no mapa
const LIMITE_KM = 2;                          // até quantos km da rota um destino conta como "no caminho"
const SEGUNDOS_POR_VIAGEM = Number(process.env.SEGUNDOS_POR_VIAGEM) || 60; // duração da simulação
const MAX_PONTOS_ROTA = 400;
const OCORRENCIAS = ['Normal', 'Trânsito Intenso', 'Pane Mecânica'];
const USER_AGENT = 'SME-Acotel/1.0 (projeto escolar)';

// Frota pré-definida (só é criada se a tabela de veículos estiver vazia)
const FROTA_INICIAL = [
    ['ABC-1D23', 'Caminhão Médio', 'Roberto Silva'],
    ['DEF-2E34', 'Caminhão Pesado', 'Carlos Mendes'],
    ['GHI-3F45', 'Van', 'Ana Souza'],
    ['JKL-4G56', 'Moto', 'Pedro Lima'],
    ['MNO-5H67', 'Caminhão Médio', 'Marcos Oliveira']
];

// ---------- Banco de dados ----------
const db = new sqlite3.Database(path.join(__dirname, 'sme.db'), (err) => {
    if (err) console.error('Erro ao conectar:', err.message);
    else console.log('Banco de dados SQLite conectado.');
});

const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
        if (err) reject(err);
        else resolve({ lastID: this.lastID, changes: this.changes });
    });
});
const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
});
const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
});

// Garante que um erro dentro de uma rota vire resposta JSON (e não derrube o servidor)
const assincrono = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((err) => {
        console.error(err);
        res.status(500).json({ erro: err.message });
    });

async function garantirColuna(tabela, coluna, definicao) {
    const colunas = await dbAll(`PRAGMA table_info(${tabela})`);
    if (!colunas.some((c) => c.name === coluna)) {
        await dbRun(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
    }
}

async function iniciarBanco() {
    await dbRun(`CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario TEXT UNIQUE,
        senha TEXT,
        setor TEXT
    )`);

    await dbRun(`CREATE TABLE IF NOT EXISTS pedidos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        codigo TEXT,
        cliente TEXT,
        produto TEXT,
        quantidade INTEGER,
        endereco TEXT,
        dataPrevista TEXT,
        status TEXT DEFAULT 'Cadastrado',
        tipoVeiculo TEXT DEFAULT 'Caminhão Médio',
        placa TEXT DEFAULT 'ABC-1D23',
        motorista TEXT DEFAULT 'Roberto Silva',
        ocorrencia TEXT DEFAULT 'Normal',
        progresso INTEGER DEFAULT 0,
        lat REAL,
        lng REAL,
        viagemId INTEGER,
        pontoRota REAL
    )`);

    await dbRun(`CREATE TABLE IF NOT EXISTS veiculos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        placa TEXT UNIQUE,
        tipo TEXT,
        motorista TEXT
    )`);

    await dbRun(`CREATE TABLE IF NOT EXISTS viagens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        placa TEXT,
        tipoVeiculo TEXT,
        motorista TEXT,
        ocorrencia TEXT DEFAULT 'Normal',
        status TEXT DEFAULT 'Em Rota',
        progresso REAL DEFAULT 0,
        rota TEXT,
        criadoEm TEXT
    )`);

    // Bancos antigos: adiciona as colunas novas se ainda não existirem
    await garantirColuna('pedidos', 'progresso', 'INTEGER DEFAULT 0');
    await garantirColuna('pedidos', 'lat', 'REAL');
    await garantirColuna('pedidos', 'lng', 'REAL');
    await garantirColuna('pedidos', 'viagemId', 'INTEGER');
    await garantirColuna('pedidos', 'pontoRota', 'REAL');

    // Pedidos "Em Rota" do modelo antigo (sem viagem) voltam pra fila para serem despachados de novo
    await dbRun("UPDATE pedidos SET status = 'Separado' WHERE status = 'Em Rota' AND viagemId IS NULL");

    const usuarios = await dbGet('SELECT COUNT(*) AS total FROM usuarios');
    if (usuarios.total === 0) {
        for (const setor of ['vendas', 'estoque', 'transporte', 'atendimento', 'admin']) {
            await dbRun('INSERT INTO usuarios (usuario, senha, setor) VALUES (?, ?, ?)', [setor, '123', setor]);
        }
    }

    const frota = await dbGet('SELECT COUNT(*) AS total FROM veiculos');
    if (frota.total === 0) {
        for (const [placa, tipo, motorista] of FROTA_INICIAL) {
            await dbRun('INSERT INTO veiculos (placa, tipo, motorista) VALUES (?, ?, ?)', [placa, tipo, motorista]);
        }
    }
}

// ---------- Geometria ----------
function distKm(a, b) {
    const R = 6371;
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b[0] - a[0]);
    const dLng = rad(b[1] - a[1]);
    const h = Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
}

// Distância de um ponto até um segmento (projeção plana local, boa para poucos km)
function distPontoSegmentoKm(p, a, b) {
    const kmLat = 110.57;
    const kmLng = 111.32 * Math.cos((p[0] * Math.PI) / 180);
    const ax = (a[1] - p[1]) * kmLng, ay = (a[0] - p[0]) * kmLat;
    const bx = (b[1] - p[1]) * kmLng, by = (b[0] - p[0]) * kmLat;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    return Math.hypot(ax + t * dx, ay + t * dy);
}

function distPontoLinhaKm(p, linha) {
    if (linha.length === 1) return distKm(p, linha[0]);
    let menor = Infinity;
    for (let i = 0; i < linha.length - 1; i++) {
        const d = distPontoSegmentoKm(p, linha[i], linha[i + 1]);
        if (d < menor) menor = d;
    }
    return menor;
}

function reduzirRota(linha, max = MAX_PONTOS_ROTA) {
    if (linha.length <= max) return linha;
    const passo = (linha.length - 1) / (max - 1);
    const resultado = [];
    for (let i = 0; i < max; i++) resultado.push(linha[Math.round(i * passo)]);
    return resultado;
}

// Quando o serviço de rotas falha: linha reta com pontos intermediários (para o veículo andar "suave")
function interpolar(pontos, passos = 40) {
    const linha = [];
    for (let i = 0; i < pontos.length - 1; i++) {
        for (let s = 0; s < passos; s++) {
            const t = s / passos;
            linha.push([
                pontos[i][0] + (pontos[i + 1][0] - pontos[i][0]) * t,
                pontos[i][1] + (pontos[i + 1][1] - pontos[i][1]) * t
            ]);
        }
    }
    linha.push(pontos[pontos.length - 1]);
    return linha;
}

// ---------- Serviços externos (mapa) ----------
async function buscarJson(url, timeoutMs = 8000) {
    const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
}

async function geocodificar(endereco) {
    try {
        const dados = await buscarJson(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(endereco)}`
        );
        if (Array.isArray(dados) && dados.length > 0) {
            return [parseFloat(dados[0].lat), parseFloat(dados[0].lon)];
        }
    } catch (err) {
        console.error('Geocodificação falhou:', err.message);
    }
    return null;
}

const cacheRotas = new Map();

// pontos = [[lat, lng], ...] -> devolve a linha da rota [[lat, lng], ...]
async function buscarRota(pontos) {
    const chave = pontos.map((p) => p.join(',')).join(';');
    if (cacheRotas.has(chave)) return cacheRotas.get(chave);
    try {
        const coords = pontos.map((p) => `${p[1]},${p[0]}`).join(';');
        const dados = await buscarJson(
            `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`
        );
        if (dados.routes && dados.routes.length > 0) {
            const linha = dados.routes[0].geometry.coordinates.map((c) => [c[1], c[0]]);
            if (cacheRotas.size >= 200) cacheRotas.delete(cacheRotas.keys().next().value);
            cacheRotas.set(chave, linha);
            return linha;
        }
    } catch (err) {
        console.error('Rota (OSRM) falhou, usando linha reta:', err.message);
    }
    return interpolar(pontos);
}

// Devolve as coordenadas do pedido (tenta localizar o endereço de novo se ainda não tiver)
async function obterCoordenadas(pedido) {
    if (pedido.lat != null && pedido.lng != null) return [pedido.lat, pedido.lng];
    const coords = await geocodificar(pedido.endereco);
    if (coords) {
        await dbRun('UPDATE pedidos SET lat = ?, lng = ? WHERE id = ?', [coords[0], coords[1], pedido.id]);
        pedido.lat = coords[0];
        pedido.lng = coords[1];
    }
    return coords;
}

async function gerarCodigoUnico() {
    for (let i = 0; i < 20; i++) {
        const codigo = 'ACO-' + Math.floor(1000 + Math.random() * 9000);
        const existe = await dbGet('SELECT id FROM pedidos WHERE codigo = ?', [codigo]);
        if (!existe) return codigo;
    }
    return 'ACO-' + Date.now().toString().slice(-6);
}

// Velocidade da simulação em % da rota por segundo (0 = parado). O navegador usa isso para animar o veículo.
function velocidadeViagem(ocorrencia) {
    const oc = ocorrencia || 'Normal';
    if (oc.includes('Pane')) return 0;
    return (100 / SEGUNDOS_POR_VIAGEM) * (oc.includes('Trânsito') ? 0.5 : 1);
}

// Se não sobrou nenhum pedido em rota na viagem, ela termina e o veículo fica livre
async function verificarViagem(viagemId) {
    if (!viagemId) return;
    const { n } = await dbGet("SELECT COUNT(*) AS n FROM pedidos WHERE viagemId = ? AND status = 'Em Rota'", [viagemId]);
    if (n === 0) {
        await dbRun("UPDATE viagens SET status = 'Concluída', progresso = 100 WHERE id = ? AND status = 'Em Rota'", [viagemId]);
    }
}

// ---------- Login ----------
app.post('/api/login', assincrono(async (req, res) => {
    const { usuario, senha } = req.body || {};
    if (!usuario || !senha) return res.status(400).json({ erro: 'Informe usuário e senha!' });

    const row = await dbGet('SELECT * FROM usuarios WHERE usuario = ? AND senha = ?', [usuario, senha]);
    if (!row) return res.status(401).json({ erro: 'Usuário ou senha inválidos!' });
    res.json({ mensagem: 'Login bem-sucedido', usuario: row.usuario, setor: row.setor });
}));

// ---------- Pedidos ----------
app.get('/api/pedidos', assincrono(async (req, res) => {
    res.json(await dbAll('SELECT * FROM pedidos ORDER BY id DESC'));
}));

app.post('/api/pedidos', assincrono(async (req, res) => {
    const { cliente, produto, quantidade, endereco, dataPrevista } = req.body || {};
    if (!cliente || !produto || !quantidade || !endereco) {
        return res.status(400).json({ erro: 'Preencha cliente, produto, quantidade e endereço!' });
    }

    const codigo = await gerarCodigoUnico();
    const coords = await geocodificar(endereco);

    const r = await dbRun(
        `INSERT INTO pedidos (codigo, cliente, produto, quantidade, endereco, dataPrevista, status, progresso, lat, lng)
         VALUES (?, ?, ?, ?, ?, ?, 'Cadastrado', 0, ?, ?)`,
        [codigo, cliente, produto, quantidade, endereco, dataPrevista, coords ? coords[0] : null, coords ? coords[1] : null]
    );
    res.json({ mensagem: 'Pedido cadastrado!', id: r.lastID, codigo, enderecoLocalizado: !!coords });
}));

app.post('/api/estoque/:id', assincrono(async (req, res) => {
    const r = await dbRun("UPDATE pedidos SET status = 'Separado' WHERE id = ? AND status = 'Cadastrado'", [req.params.id]);
    if (r.changes === 0) return res.status(404).json({ erro: 'Pedido não encontrado ou já separado!' });
    res.json({ mensagem: 'Separado no estoque!' });
}));

app.post('/api/entregar/:id', assincrono(async (req, res) => {
    const p = await dbGet('SELECT viagemId FROM pedidos WHERE id = ?', [req.params.id]);
    if (!p) return res.status(404).json({ erro: 'Pedido não encontrado!' });

    await dbRun("UPDATE pedidos SET status = 'Entregue', progresso = 100, ocorrencia = 'Normal' WHERE id = ?", [req.params.id]);
    await verificarViagem(p.viagemId);
    res.json({ mensagem: 'Entregue!' });
}));

async function excluirPedido(req, res) {
    const p = await dbGet('SELECT viagemId FROM pedidos WHERE id = ?', [req.params.id]);
    if (!p) return res.status(404).json({ erro: 'Pedido não encontrado!' });

    await dbRun('DELETE FROM pedidos WHERE id = ?', [req.params.id]);
    await verificarViagem(p.viagemId);
    res.json({ mensagem: 'Pedido excluído com sucesso!' });
}
app.delete('/api/pedidos/:id', assincrono(excluirPedido));
app.post('/api/excluir/:id', assincrono(excluirPedido));

// ---------- Frota (veículos e motoristas pré-definidos) ----------
app.get('/api/veiculos', assincrono(async (req, res) => {
    const lista = await dbAll(`
        SELECT v.id, v.placa, v.tipo, v.motorista,
               EXISTS(SELECT 1 FROM viagens g WHERE g.placa = v.placa AND g.status = 'Em Rota') AS emRota
        FROM veiculos v
        ORDER BY v.tipo, v.placa
    `);
    res.json(lista.map((v) => ({ ...v, emRota: !!v.emRota })));
}));

app.post('/api/veiculos', assincrono(async (req, res) => {
    const placa = String((req.body && req.body.placa) || '').trim().toUpperCase();
    const tipo = String((req.body && req.body.tipo) || '').trim();
    const motorista = String((req.body && req.body.motorista) || '').trim();
    if (!placa || !tipo || !motorista) {
        return res.status(400).json({ erro: 'Informe placa, tipo e motorista!' });
    }
    try {
        await dbRun('INSERT INTO veiculos (placa, tipo, motorista) VALUES (?, ?, ?)', [placa, tipo, motorista]);
    } catch (err) {
        if (/UNIQUE/i.test(err.message)) return res.status(409).json({ erro: 'Já existe um veículo com essa placa!' });
        throw err;
    }
    res.json({ mensagem: 'Veículo cadastrado!' });
}));

app.delete('/api/veiculos/:id', assincrono(async (req, res) => {
    const v = await dbGet('SELECT * FROM veiculos WHERE id = ?', [req.params.id]);
    if (!v) return res.status(404).json({ erro: 'Veículo não encontrado!' });

    const emRota = await dbGet("SELECT id FROM viagens WHERE placa = ? AND status = 'Em Rota'", [v.placa]);
    if (emRota) return res.status(409).json({ erro: 'Esse veículo está em rota e não pode ser removido agora!' });

    await dbRun('DELETE FROM veiculos WHERE id = ?', [req.params.id]);
    res.json({ mensagem: 'Veículo removido!' });
}));

// ---------- Rota compartilhada: quais pedidos separados estão no caminho deste? ----------
app.get('/api/sugestoes/:id', assincrono(async (req, res) => {
    const alvo = await dbGet('SELECT * FROM pedidos WHERE id = ?', [req.params.id]);
    if (!alvo) return res.status(404).json({ erro: 'Pedido não encontrado!' });

    const outros = await dbAll("SELECT * FROM pedidos WHERE status = 'Separado' AND id != ? ORDER BY id LIMIT 10", [alvo.id]);
    if (outros.length === 0) return res.json([]);

    const cAlvo = await obterCoordenadas(alvo);
    if (!cAlvo) return res.json([]);

    const rotaAlvo = await buscarRota([BASE_ACOTEL, cAlvo]);
    const sugestoes = [];

    for (const outro of outros) {
        const cOutro = await obterCoordenadas(outro);
        if (!cOutro) continue;

        // O outro destino fica na rota deste pedido? Ou este destino fica na rota do outro?
        let distancia = distPontoLinhaKm(cOutro, rotaAlvo);
        if (distancia > LIMITE_KM) {
            const rotaOutro = await buscarRota([BASE_ACOTEL, cOutro]);
            distancia = distPontoLinhaKm(cAlvo, rotaOutro);
        }

        if (distancia <= LIMITE_KM) {
            sugestoes.push({
                id: outro.id,
                codigo: outro.codigo,
                cliente: outro.cliente,
                endereco: outro.endereco,
                distanciaKm: Math.round(distancia * 10) / 10
            });
        }
    }
    res.json(sugestoes);
}));

// ---------- Viagens (um veículo, uma ou mais entregas) ----------
app.post('/api/viagens', assincrono(async (req, res) => {
    const { pedidoIds, placa } = req.body || {};
    const ids = [...new Set((Array.isArray(pedidoIds) ? pedidoIds : []).map(Number).filter(Number.isInteger))];
    if (ids.length === 0 || !placa) {
        return res.status(400).json({ erro: 'Escolha o veículo e ao menos um pedido!' });
    }

    const veiculo = await dbGet('SELECT * FROM veiculos WHERE placa = ?', [placa]);
    if (!veiculo) return res.status(404).json({ erro: 'Veículo não encontrado na frota!' });

    const ocupado = await dbGet("SELECT id FROM viagens WHERE placa = ? AND status = 'Em Rota'", [placa]);
    if (ocupado) return res.status(409).json({ erro: 'Esse veículo já está em rota!' });

    const pedidos = await dbAll(`SELECT * FROM pedidos WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
    if (pedidos.length !== ids.length) return res.status(404).json({ erro: 'Algum pedido não foi encontrado!' });
    if (pedidos.some((p) => p.status !== 'Separado')) {
        return res.status(400).json({ erro: 'Só dá pra despachar pedidos já separados no estoque!' });
    }

    // Coordenadas de cada destino (se o endereço não for achado, usa o ponto padrão)
    for (const p of pedidos) {
        const coords = (await obterCoordenadas(p)) || DESTINO_PADRAO;
        p.lat = coords[0];
        p.lng = coords[1];
    }

    // Ordem das paradas: do mais perto ao mais longe do centro de distribuição
    pedidos.sort((a, b) => distKm(BASE_ACOTEL, [a.lat, a.lng]) - distKm(BASE_ACOTEL, [b.lat, b.lng]));

    const waypoints = [BASE_ACOTEL, ...pedidos.map((p) => [p.lat, p.lng])];
    const rota = reduzirRota(await buscarRota(waypoints));
    const ultimo = rota.length - 1;

    // Em que ponto (%) da rota fica cada parada
    let busca = 0;
    const pontos = pedidos.map((p, i) => {
        if (i === pedidos.length - 1) return 100;
        let melhor = busca;
        let menor = Infinity;
        for (let k = busca; k <= ultimo; k++) {
            const d = distKm([p.lat, p.lng], rota[k]);
            if (d < menor) { menor = d; melhor = k; }
        }
        busca = melhor;
        return ultimo > 0 ? (melhor / ultimo) * 100 : 100;
    });

    const viagem = await dbRun(
        `INSERT INTO viagens (placa, tipoVeiculo, motorista, ocorrencia, status, progresso, rota, criadoEm)
         VALUES (?, ?, ?, 'Normal', 'Em Rota', 0, ?, datetime('now'))`,
        [veiculo.placa, veiculo.tipo, veiculo.motorista, JSON.stringify(rota)]
    );

    for (let i = 0; i < pedidos.length; i++) {
        const p = pedidos[i];
        await dbRun(
            `UPDATE pedidos SET status = 'Em Rota', viagemId = ?, tipoVeiculo = ?, placa = ?, motorista = ?,
                    ocorrencia = 'Normal', progresso = 0, pontoRota = ?, lat = ?, lng = ? WHERE id = ?`,
            [viagem.lastID, veiculo.tipo, veiculo.placa, veiculo.motorista, pontos[i], p.lat, p.lng, p.id]
        );
    }

    res.json({ mensagem: 'Viagem iniciada!', viagemId: viagem.lastID, entregas: pedidos.length });
}));

// Viagens em andamento (usado pela Torre de Controle)
app.get('/api/viagens', assincrono(async (req, res) => {
    const viagens = await dbAll(
        "SELECT id, placa, tipoVeiculo, motorista, ocorrencia, status, progresso FROM viagens WHERE status = 'Em Rota' ORDER BY id DESC"
    );
    for (const v of viagens) {
        v.velocidade = velocidadeViagem(v.ocorrencia);
        v.paradas = await dbAll(
            `SELECT id, codigo, cliente, produto, quantidade, endereco, status, progresso, pontoRota, lat, lng
             FROM pedidos WHERE viagemId = ? ORDER BY pontoRota`,
            [v.id]
        );
    }
    res.json(viagens);
}));

app.get('/api/viagens/:id/rota', assincrono(async (req, res) => {
    const v = await dbGet('SELECT rota FROM viagens WHERE id = ?', [req.params.id]);
    if (!v) return res.status(404).json({ erro: 'Viagem não encontrada!' });
    res.json(JSON.parse(v.rota || '[]'));
}));

app.post('/api/viagens/:id/ocorrencia', assincrono(async (req, res) => {
    const ocorrencia = req.body && req.body.ocorrencia;
    if (!OCORRENCIAS.includes(ocorrencia)) return res.status(400).json({ erro: 'Ocorrência inválida!' });

    const r = await dbRun("UPDATE viagens SET ocorrencia = ? WHERE id = ? AND status = 'Em Rota'", [ocorrencia, req.params.id]);
    if (r.changes === 0) return res.status(404).json({ erro: 'Viagem não encontrada ou já concluída!' });

    await dbRun("UPDATE pedidos SET ocorrencia = ? WHERE viagemId = ? AND status = 'Em Rota'", [ocorrencia, req.params.id]);
    res.json({ mensagem: 'Ocorrência atualizada!' });
}));

// ---------- Rastreio público (cliente) ----------
// Só devolve dados do próprio pedido: nada dos outros clientes que dividem o mesmo veículo.
app.get('/api/rastreio/:codigo', assincrono(async (req, res) => {
    const codigo = String(req.params.codigo || '').trim().toUpperCase();
    const p = await dbGet('SELECT * FROM pedidos WHERE UPPER(codigo) = ?', [codigo]);
    if (!p) return res.status(404).json({ erro: 'Pedido não encontrado.' });

    const resposta = {
        codigo: p.codigo,
        status: p.status,
        produto: p.produto,
        quantidade: p.quantidade,
        endereco: p.endereco,
        dataPrevista: p.dataPrevista,
        progresso: p.progresso || 0,
        base: BASE_ACOTEL,
        destino: p.lat != null && p.lng != null ? [p.lat, p.lng] : null,
        viagem: null
    };

    if (p.viagemId) {
        const v = await dbGet('SELECT * FROM viagens WHERE id = ?', [p.viagemId]);
        if (v) {
            const rota = JSON.parse(v.rota || '[]');
            const indice = rota.length ? Math.round((v.progresso / 100) * (rota.length - 1)) : 0;
            const antes = await dbGet(
                "SELECT COUNT(*) AS n FROM pedidos WHERE viagemId = ? AND status = 'Em Rota' AND pontoRota < ?",
                [v.id, p.pontoRota == null ? 100 : p.pontoRota]
            );
            resposta.viagem = {
                tipoVeiculo: v.tipoVeiculo,
                placa: v.placa,
                motorista: String(v.motorista || '').split(' ')[0],
                ocorrencia: v.ocorrencia,
                encerrada: v.status !== 'Em Rota',
                progresso: v.progresso,
                velocidade: v.status === 'Em Rota' ? velocidadeViagem(v.ocorrencia) : 0,
                posicao: rota[indice] || null,
                paradasAntes: p.status === 'Em Rota' ? antes.n : 0
            };
            if (req.query.rota === '1') resposta.viagem.rota = rota;
        }
    }

    res.json(resposta);
}));

// ---------- Simulação do GPS (roda no servidor, então o cliente vê o veículo andar mesmo sem a Torre aberta) ----------
let simulando = false;
async function avancarViagens() {
    if (simulando) return;
    simulando = true;
    try {
        const viagens = await dbAll("SELECT id, progresso, ocorrencia FROM viagens WHERE status = 'Em Rota'");
        for (const v of viagens) {
            const velocidade = velocidadeViagem(v.ocorrencia); // % por segundo (0 = veículo parado)
            if (velocidade === 0) continue;

            const novo = Math.min(100, v.progresso + velocidade);

            await dbRun('UPDATE viagens SET progresso = ? WHERE id = ?', [novo, v.id]);
            await dbRun(
                `UPDATE pedidos SET progresso = MIN(100, CAST(ROUND(? * 100.0 / MAX(COALESCE(pontoRota, 100), 1)) AS INTEGER))
                 WHERE viagemId = ? AND status = 'Em Rota'`,
                [novo, v.id]
            );
            // Quem já ficou pra trás no caminho foi entregue
            await dbRun(
                `UPDATE pedidos SET status = 'Entregue', progresso = 100, ocorrencia = 'Normal'
                 WHERE viagemId = ? AND status = 'Em Rota' AND pontoRota <= ?`,
                [v.id, novo]
            );
            await verificarViagem(v.id);
        }
    } catch (err) {
        console.error('Erro na simulação:', err.message);
    } finally {
        simulando = false;
    }
}

// ---------- Inicialização ----------
const PORT = process.env.PORT || 3000;

iniciarBanco()
    .then(() => {
        setInterval(avancarViagens, 1000);
        app.listen(PORT, () => {
            console.log(`Servidor rodando em http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Falha ao preparar o banco de dados:', err);
        process.exit(1);
    });