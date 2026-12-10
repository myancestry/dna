<script lang="ts">
  let {
    label,
    options,
    second = $bindable(false)
  }: { label: string; options: readonly [string, string]; second: boolean } = $props();
</script>

<div class="segmented" role="group" aria-label={label}>
  {#each options as option, i}
    <button type="button" aria-pressed={second === (i === 1)} onclick={() => (second = i === 1)}>
      {option}
    </button>
  {/each}
</div>
