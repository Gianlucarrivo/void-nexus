import {setLanguage,language} from '../i18n';
import type {} from './source';

setLanguage(window.nexusSource?.language || 'en');
window.document.documentElement.lang = language;
