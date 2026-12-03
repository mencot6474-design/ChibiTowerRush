import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pixi.js/') || id.includes('node_modules/@pixi/')) {
            return 'pixi-vendor';
          }
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (id.includes('/src/render/') || id.includes('\\src\\render\\')) return 'game-render';
          if (
            id.includes('ComboBookModal') ||
            id.includes('ComboBookData') ||
            id.includes('EndingCutsceneModal') ||
            id.includes('SettingsModal') ||
            id.includes('GuideModal') ||
            id.includes('UnitsScreen') ||
            id.includes('SkillsScreen') ||
            id.includes('SoulPartsScreen') ||
            id.includes('GachaScreen') ||
            id.includes('ForgeScreen') ||
            id.includes('BattleHudScreen') ||
            id.includes('RunPhasesScreen')
          ) {
            return undefined;
          }
          if (id.includes('/src/ui/') || id.includes('\\src\\ui\\')) return 'game-ui';
        },
      },
    },
  },
});
