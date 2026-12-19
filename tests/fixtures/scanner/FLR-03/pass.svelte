<script>
  let { open, onKey } = $props();
  const small = 2 < 3;
</script>

<div role="button" tabindex="0" on:click={open} on:keydown={onKey}>Invoice 2041</div>
