<script lang="ts">
  import { dayName, fmtDay } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import Arrows from '../parts/Arrows.svelte';
  import Days from '../parts/Days.svelte';
  import Fit from '../parts/Fit.svelte';
  import Icon from '../parts/Icon.svelte';
  import Schedule from '../parts/Schedule.svelte';
  import Later from './Later.svelte';
</script>

<div class="panel agenda">
  <div class="pair">
    <div class="row wrap"><h2>{fmtDay(a.day)}</h2><span class="weekday">{dayName(a.day)}</span></div>
    <div class="row"><Arrows /><button type="button" class="link" onclick={() => a.go('calendar')}>Takvim <Icon name="out" /></button></div>
  </div>
  <Days />
  <!-- Ajanda içeriği kadar yer kaplar. Kalabalık günde GitLab listesine de yer kalsın diye fazlası kendi içinde kayar. -->
  <Fit rows={0} row=".event,.laterrow" what="toplantı"><Schedule /><Later /></Fit>
</div>
