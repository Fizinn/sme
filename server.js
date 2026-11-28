const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());
// Caminho absoluto: funciona no Render independente da pasta de onde o node foi iniciado
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(path.join(__dirname, 'sme.db'), (err) => {
    if (err) console.error("Erro ao conectar:", err.message);
    else console.log("Banco de dados SQLite conectado.");
});

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario TEXT UNIQUE,
        senha TEXT,
        setor TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS pedidos (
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
        progresso INTEGER DEFAULT 0
    )`, () => {
        // Só adiciona a coluna "progresso" se ela ainda não existir (bancos antigos)
        db.all("PRAGMA table_info(pedidos)", [], (err, cols) => {
            if (!err && cols && !cols.some(c => c.name === 'progresso')) {
                db.run("ALTER TABLE pedidos ADD COLUMN progresso INTEGER DEFAULT 0");
            }
        });

        db.get("SELECT COUNT(*) as total FROM usuarios", (err, row) => {
            if (row && row.total === 0) {
                const stmt = db.prepare("INSERT INTO usuarios (usuario, senha, setor) VALUES (?, ?, ?)");
                stmt.run("vendas", "123", "vendas");
                stmt.run("estoque", "123", "estoque");
                stmt.run("transporte", "123", "transporte");
                stmt.run("atendimento", "123", "atendimento");
                stmt.run("admin", "123", "admin");
                stmt.finalize();
            }
        });
    });
});

app.post('/api/login', (req, res) => {
    const { usuario, senha } = req.body || {};
    if (!usuario || !senha) return res.status(400).json({ erro: "Informe usuário e senha!" });

    db.get("SELECT * FROM usuarios WHERE usuario = ? AND senha = ?", [usuario, senha], (err, row) => {
        if (err) return res.status(500).json({ erro: err.message });
        if (!row) return res.status(401).json({ erro: "Usuário ou senha inválidos!" });
        res.json({ mensagem: "Login bem-sucedido", usuario: row.usuario, setor: row.setor });
    });
});

app.get('/api/pedidos', (req, res) => {
    db.all("SELECT * FROM pedidos ORDER BY id DESC", [], (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(rows);
    });
});

app.post('/api/pedidos', (req, res) => {
    const { cliente, produto, quantidade, endereco, dataPrevista } = req.body || {};
    if (!cliente || !produto || !quantidade || !endereco) {
        return res.status(400).json({ erro: "Preencha cliente, produto, quantidade e endereço!" });
    }
    const codigo = 'ACO-' + Math.floor(1000 + Math.random() * 9000);

    db.run(`INSERT INTO pedidos (codigo, cliente, produto, quantidade, endereco, dataPrevista, status, progresso) VALUES (?, ?, ?, ?, ?, ?, 'Cadastrado', 0)`,
        [codigo, cliente, produto, quantidade, endereco, dataPrevista], function (err) {
            if (err) return res.status(500).json({ erro: err.message });
            res.json({ mensagem: "Pedido cadastrado!", id: this.lastID, codigo });
        }
    );
});

app.post('/api/estoque/:id', (req, res) => {
    db.run(`UPDATE pedidos SET status = 'Separado' WHERE id = ?`, [req.params.id], function (err) {
        if (err) return res.status(500).json({ erro: err.message });
        if (this.changes === 0) return res.status(404).json({ erro: "Pedido não encontrado!" });
        res.json({ mensagem: "Separado no estoque!" });
    });
});

app.post('/api/transporte/:id', (req, res) => {
    const { id } = req.params;
    const { tipoVeiculo, placa, motorista, ocorrencia } = req.body || {};

    db.run(`UPDATE pedidos SET tipoVeiculo = ?, placa = ?, motorista = ?, ocorrencia = ?, status = 'Em Rota' WHERE id = ?`,
        [tipoVeiculo, placa, motorista, ocorrencia || 'Normal', id], function (err) {
            if (err) return res.status(500).json({ erro: err.message });
            if (this.changes === 0) return res.status(404).json({ erro: "Pedido não encontrado!" });
            res.json({ mensagem: "Transporte atualizado!" });
        }
    );
});

app.post('/api/progresso', (req, res) => {
    const { id, progresso } = req.body || {};
    db.run(`UPDATE pedidos SET progresso = ? WHERE id = ?`, [progresso, id], function (err) {
        if (err) return res.status(500).json({ erro: err.message });
        if (this.changes === 0) return res.status(404).json({ erro: "Pedido não encontrado!" });
        res.json({ ok: true });
    });
});

app.post('/api/entregar/:id', (req, res) => {
    db.run(`UPDATE pedidos SET status = 'Entregue', progresso = 100, ocorrencia = 'Normal' WHERE id = ?`, [req.params.id], function (err) {
        if (err) return res.status(500).json({ erro: err.message });
        if (this.changes === 0) return res.status(404).json({ erro: "Pedido não encontrado!" });
        res.json({ mensagem: "Entregue!" });
    });
});

function excluirPedido(req, res) {
    db.run(`DELETE FROM pedidos WHERE id = ?`, [req.params.id], function (err) {
        if (err) return res.status(500).json({ erro: err.message });
        if (this.changes === 0) return res.status(404).json({ erro: "Pedido não encontrado!" });
        res.json({ mensagem: "Pedido excluído com sucesso!" });
    });
}

app.delete('/api/pedidos/:id', excluirPedido);
app.post('/api/excluir/:id', excluirPedido);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});