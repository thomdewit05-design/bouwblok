import { createRoot } from 'react-dom/client';
import App from './App';
import { getLang, useLang } from './i18n';
import './styles.css';

document.documentElement.lang = getLang();

/** Bij een andere taal de hele app opnieuw opbouwen, zodat alle teksten meteen kloppen. */
function Root() {
  const lang = useLang();
  return <App key={lang} />;
}

createRoot(document.getElementById('root')!).render(<Root />);
