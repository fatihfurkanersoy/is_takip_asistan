<script lang="ts">
  import { dayName, fmtDay } from '../../core/dates.ts';
  import { a } from '../lib/app.svelte.ts';
  import Arrows from '../parts/Arrows.svelte';
  import Days from '../parts/Days.svelte';
  import Fit from '../parts/Fit.svelte';
  import Schedule from '../parts/Schedule.svelte';
  import Later from './Later.svelte';
</script>

<div class="panel agenda">
  <div class="pair">
    <div class="row wrap"><h2>{fmtDay(a.day)}</h2>{#if !a.picked}<span class="weekday">{dayName(a.day)}</span>{/if}</div>
    <Arrows />
  </div>
  <Days />
  <!-- Altındaki günlük özeti de proje kartları gibi ekranda kalır, toplantılara kalan yer azalabilir. -->
  <Fit rows={Math.min(a.settings.rows, 0)} row=".event,.laterrow" what="toplantı" least={180}><Schedule /><Later /></Fit>
</div>
