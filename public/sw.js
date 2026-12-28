/* Só recebe o lembrete diário. Não guarda páginas nem intercepta pedidos. */
self.addEventListener('push', (e) => {
  const { titulo, texto } = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(titulo ?? 'Hora do mergulho', { body: texto, icon: '/marca/icone-192.png', badge: '/marca/icone-192.png', tag: 'lembrete', lang: 'pt-BR' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((abas) => { const aba = abas.find((a) => new URL(a.url).pathname.startsWith('/app')); return aba ? aba.focus() : self.clients.openWindow('/app'); }));
});
