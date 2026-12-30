// Kein Modul, damit es auch läuft, wenn die App selbst nicht startet: Bleibt die Seite leer, wird sie einmal neu geladen,
// danach gibt es einen Knopf. Auf dem Startbildschirm des iPhones hat der Browser nämlich keinen eigenen.
setTimeout(() => {
  const app = document.getElementById('app');
  if (app.firstChild) return;
  const zuletzt = Number(sessionStorage.getItem('neu-geladen'));
  if (Date.now() - zuletzt > 60000) {
    sessionStorage.setItem('neu-geladen', Date.now());
    location.reload();
    return;
  }
  const knopf = document.createElement('button');
  knopf.className = 'gross';
  knopf.textContent = 'Neu laden';
  knopf.onclick = () => location.reload();
  const text = document.createElement('p');
  text.textContent = 'Die App startet gerade nicht. Deine Aufgaben sind nicht gelöscht.';
  const main = document.createElement('main');
  main.className = 'stoerung';
  main.append(text, knopf);
  app.append(main);
}, 5000);
