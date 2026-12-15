<script lang="ts">
  // An o with two dots: the "ohh, I get it" face. Drawn by tools/make_icons.py.
  let { size = 32 }: { size?: number } = $props();
</script>

<img class="logo" src="{import.meta.env.BASE_URL}icon.svg" width={size} height={size} alt="" draggable="false">

<style>
  /* the hairline keeps the ink tile visible on dark themes */
  .logo{display:block;flex:none;user-select:none;border-radius:6%;box-shadow:0 0 0 1px var(--line)}
</style>
