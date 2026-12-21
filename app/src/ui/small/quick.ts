import { mount } from 'svelte';
import '../design/tasarim.css';
import '../app.css';
import './small.css';
import { a } from '../lib/app.svelte.ts';
import Quick from './Quick.svelte';

mount(Quick, { target: document.getElementById('uygulama')! });
void a.start();
