<script lang="ts">
  import type { Dashboard } from '../../domain/dashboard';
  import { tr } from '../../i18n/locale';
  import { fmt, pct } from '../../shared/format/numbers';

  interface Props {
    model: Dashboard | null;
    onQc: () => void;
  }

  let { model, onQc }: Props = $props();
</script>

<section id="stats" class="metrics snps" aria-labelledby="stats-title">
  <div class="row">
    <h2 id="stats-title">{tr('Genotype breakdown')}</h2>

    <button type="button" disabled={!model} class="link" onclick={onQc}> QC </button>
  </div>

  <div class="statline">
    <strong class="number">{model ? fmt(model.snps) : '—'}</strong>
    <span>{tr('called SNPs')}</span>
  </div>

  <div class="split" aria-hidden="true">
    <i style:flex={model?.homo ?? 0}></i>
    <i style:flex={model?.hetero ?? 0}></i>
  </div>

  <dl class="legend genotype-values">
    <div>
      <dt>
        <i></i>{tr('Homozygous')}
      </dt>
      <dd>{model ? pct(model.homo) : '—'}</dd>
    </div>

    <div>
      <dt>
        <i></i>{tr('Heterozygous')}
      </dt>
      <dd>{model ? pct(model.hetero) : '—'}</dd>
    </div>
  </dl>

  <p class="extra">
    {tr(
      'The genotype breakdown uses all called SNPs. Changing the minimum run length leaves these values unchanged.'
    )}
  </p>
</section>
