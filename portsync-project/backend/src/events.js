// Server-Sent Events (SSE) hub with Heartbeat & Sequence Tracking
const clients = new Set();
let heartbeatTimer = null;
let eventSeq = 0;

function ensureHeartbeat() {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (clients.size === 0) return;
    const ping = `event: ping\ndata: ${Date.now()}\n\n`;
    for (const client of clients) {
      try {
        client.write(ping);
      } catch {
        clients.delete(client);
      }
    }
  }, 15000);
}

export function addClient(res) {
  clients.add(res);
  ensureHeartbeat();
  res.on('close', () => {
    clients.delete(res);
  });
}

export function publish(event) {
  eventSeq++;
  const enriched = {
    ...event,
    seq: eventSeq,
    timestamp: new Date().toISOString()
  };
  const payload = `data: ${JSON.stringify(enriched)}\n\n`;
  for (const client of clients) {
    try {
      client.write(payload);
    } catch {
      clients.delete(client);
    }
  }
}

export function getClientCount() {
  return clients.size;
}

export function getLastSeq() {
  return eventSeq;
}
