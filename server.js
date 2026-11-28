const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

const db = new sqlite3.Database('./sme.db', (err) => {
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
        // Garante a coluna progresso caso a tabela já exista
        db.run("ALTER TABLE pedidos ADD COLUMN progresso INTEGER DEFAULT 0", () => {});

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
    const { usuario, senha } = req.body;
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
    const { cliente, produto, quantidade, endereco, dataPrevista } = req.body;
    const codigo = 'ACO-' + Math.floor(1000 + Math.random() * 9000);
    
    db.run(`INSERT INTO pedidos (codigo, cliente, produto, quantidade, endereco, dataPrevista, status, progresso) VALUES (?, ?, ?, ?, ?, ?, 'Cadastrado', 0)`,
        [codigo, cliente, produto, quantidade, endereco, dataPrevista], function(err) {
            if (err) return res.status(500).json({ erro: err.message });
            res.json({ mensagem: "Pedido cadastrado!", id: this.lastID, codigo });
        }
    );
});

app.post('/api/estoque/:id', (req, res) => {
    db.run(`UPDATE pedidos SET status = 'Separado' WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Separado no estoque!" });
    });
});

app.post('/api/transporte/:id', (req, res) => {
    const { id } = req.params;
    const { tipoVeiculo, placa, motorista, ocorrencia } = req.body;
    
    db.run(`UPDATE pedidos SET tipoVeiculo = ?, placa = ?, motorista = ?, ocorrencia = ?, status = 'Em Rota' WHERE id = ?`,
        [tipoVeiculo, placa, motorista, ocorrencia || 'Normal', id], (err) => {
            if (err) return res.status(500).json({ erro: err.message });
            res.json({ mensagem: "Transporte atualizado!" });
        }
    );
});

// Salva a porcentagem exata do caminhão no banco de dados
app.post('/api/progresso', (req, res) => {
    const { id, progresso } = req.body;
    db.run(`UPDATE pedidos SET progresso = ? WHERE id = ?`, [progresso, id], (err) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ ok: true });
    });
});

app.post('/api/entregar/:id', (req, res) => {
    db.run(`UPDATE pedidos SET status = 'Entregue', progresso = 100, ocorrencia = 'Normal' WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Entregue!" });
    });
});

// Exclusão robusta (compatível com DELETE e POST)
app.delete('/api/pedidos/:id', (req, res) => {
    db.run(`DELETE FROM pedidos WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Pedido excluído com sucesso!" });
    });
});

app.post('/api/excluir/:id', (req, res) => {
    db.run(`DELETE FROM pedidos WHERE id = ?`, [req.params.id], (err) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Pedido excluído com sucesso!" });
    });
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});