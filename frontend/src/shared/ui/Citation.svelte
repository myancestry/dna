<script lang="ts">
  import { type Source, sources } from '../../domain/sources';

  let { id }: { id: Source } = $props();
  let source = $derived(sources[id]);
</script>

<a
  class="citation"
  href={`https://doi.org/${source.doi}`}
  title={source.title}
  target="_blank"
  rel="noopener noreferrer">
  {source.author}
</a>
