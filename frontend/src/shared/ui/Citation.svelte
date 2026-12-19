<script lang="ts">
  import { type Source, sources } from '../../domain/sources';
  import { tr } from '../../i18n/locale';

  let { id }: { id: Source } = $props();

  let source = $derived(sources[id]);
</script>

<a
  class="citation"
  href={'url' in source ? source.url : `https://doi.org/${source.doi}`}
  title={id === 'founder' ? tr('Founder effect') : source.title}
  target="_blank"
  rel="noopener noreferrer">
  {id === 'founder' ? tr('NHGRI glossary') : source.author}
</a>
