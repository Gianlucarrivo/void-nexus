import {getLanguage} from 'obsidian';
import {setLanguage} from '../i18n';

// Run before UI modules build their localized controls.
setLanguage(typeof getLanguage === 'function' ? getLanguage() : window.document?.documentElement.lang || 'en');
