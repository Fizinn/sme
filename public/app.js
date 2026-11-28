// Função para calcular o progresso da entrega em tempo real
function calcularProgresso(pedido) {
    if (!pedido.hora_saida || pedido.status !== 'Em Rota') {
        return pedido.status === 'Entregue' ? 100 : 0;
    }

    const tempoSaida = new Date(pedido.hora_saida).getTime();
    const agora = Date.now();
    const duracaoTotalMs = (pedido.duracao_minutos || 15) * 60 * 1000; // 15 minutos por defeito
    
    let progresso = ((agora - tempoSaida) / duracaoTotalMs) * 100;
    
    if (progresso >= 100) {
        return 100; // Chegou ao destino
    }
    
    return Math.floor(progresso);
}