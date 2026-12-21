import { mount } from 'svelte';
import '../design/tasarim.css';
import '../app.css';
import './small.css';
import Reminder from './Reminder.svelte';

mount(Reminder, { target: document.getElementById('uygulama')! });
