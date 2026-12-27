import { mount } from 'svelte';
import './design/tasarim.css';
import './app.css';
import './gitlab/gitlab.css';
import './chat/chat.css';
import App from './App.svelte';
import { a } from './lib/app.svelte.ts';

mount(App, { target: document.getElementById('uygulama')! });
void a.start();
