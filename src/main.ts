import { createApp } from 'vue';
import { createPinia } from 'pinia';
import router from './router';
import App from './App.vue';

// Import existing Pastel Minimalist CSS design system
import '../css/variables.css';
import '../css/base.css';
import '../css/components.css';
import '../css/views.css';
import '../css/animations.css';

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);

app.mount('#app');
