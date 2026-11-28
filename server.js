const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Ligação à base de dados SQLite
const dbFile = path.join(__dirname, 'sme.db');
const db = new sqlite3.Database(dbFile, (err) => {
    if (err) {
        console.error('Erro ao abrir a base de dados', err.message);
    } else {
        console.log('Base de dados SQLite conectada.');
    }
});

// Criar tabela de pedidos com campos de controlo de tempo em rota
db.run(`CREATE TABLE IF NOT EXISTS pedidos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT,
    cliente TEXT,
    endereco TEXT,
    produto TEXT,
    caminhao TEXT,
    motorista TEXT,
    status TEXT,
    hora_saida TEXT,
    duracao_minutos INTEGER DEFAULT 15
)`);

// Rota para listar todos os pedidos
app.get('/api/pedidos', (req, res) => {
    db.all("SELECT * FROM pedidos", [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

// Rota para criar um novo pedido
app.post('/api/pedidos', (req, res) => {
    const { codigo, cliente, endereco, produto, caminhao, motorista } = req.body;
    const status = 'Em Rota';
    const hora_saida = new Date().toISOString(); // Regista o momento exato da saída
    const duracao_minutos = 15; // Duração estimada da rota em minutos

    const sql = `INSERT INTO pedidos (codigo, cliente, endereco, produto, caminhao, motorista, status, hora_saida, duracao_minutos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(sql, [codigo, cliente, endereco, produto, caminhao, motorista, status, hora_saida, duracao_minutos], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ 
            id: this.lastID, 
            codigo, 
            cliente, 
            endereco, 
            produto, 
            caminhao, 
            motorista, 
            status, 
            hora_saida 
        });
    });
});

// Rota para atualizar o status do pedido (ex: marcar como Entregue)
app.put('/api/pedidos/:id/status', (req, res) => {
    const { status } = req.body;
    const { id } = req.params;

    let sql = "UPDATE pedidos SET status = ? WHERE id = ?";
    let params = [status, id];

    if (status === 'Em Rota') {
        sql = "UPDATE pedidos SET status = ?, hora_saida = ? WHERE id = ?";
        params = [status, new Date().toISOString(), id];
    }

    db.run(sql, params, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true, changes: this.changes });
    });
});

// Rota para apagar um pedido
app.delete('/api/pedidos/:id', (req, res) => {
    const { id } = req.params;
    db.run("DELETE FROM pedidos WHERE id = ?", id, function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true, deletedID: id });
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});