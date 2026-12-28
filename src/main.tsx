import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/bricolage-grotesque';
import './index.css';

if (__QUERYFERN_EDITION__ === 'agency') {
  void import('./agency-main').then((module) => module.mountAgency());
} else {
  void import('./freelancer-main').then((module) => module.mountFreelancer());
}
