/**
 * mascotGifAssets.js - Mapa estático de los GIF. GENERADO por scripts/preparar_gifs.mjs: no lo edites.
 * Solo lleva require() de los archivos que existen; los que faltan quedan en null y esa combinación
 * usa la mascota animada en código (así el build nunca falla por un GIF ausente).
 *   CACTUS_GIFS[emocion][0..3]   (nivel de etapa 1..4)
 *   HAT_GIFS[emocion][1..3]      (gorros transparentes, mismo tamaño y movimiento que el cactus)
 */

export const GIFS_AVAILABLE = true;

export const CACTUS_GIFS = {
  sleeping: [require('../../assets/mascot/gif/sleeping_0.gif'), require('../../assets/mascot/gif/sleeping_1.gif'), require('../../assets/mascot/gif/sleeping_2.gif'), require('../../assets/mascot/gif/sleeping_3.gif')],
  angry: [require('../../assets/mascot/gif/angry_0.gif'), require('../../assets/mascot/gif/angry_1.gif'), require('../../assets/mascot/gif/angry_2.gif'), require('../../assets/mascot/gif/angry_3.gif')],
  happy: [require('../../assets/mascot/gif/happy_0.gif'), require('../../assets/mascot/gif/happy_1.gif'), require('../../assets/mascot/gif/happy_2.gif'), require('../../assets/mascot/gif/happy_3.gif')],
  neutral: [require('../../assets/mascot/gif/neutral_0.gif'), require('../../assets/mascot/gif/neutral_1.gif'), require('../../assets/mascot/gif/neutral_2.gif'), require('../../assets/mascot/gif/neutral_3.gif')],
  sad: [require('../../assets/mascot/gif/sad_0.gif'), require('../../assets/mascot/gif/sad_1.gif'), require('../../assets/mascot/gif/sad_2.gif'), require('../../assets/mascot/gif/sad_3.gif')],
};

export const HAT_GIFS = {
  sleeping: { 1: require('../../assets/mascot/gif/sleeping_hat1.gif'), 2: require('../../assets/mascot/gif/sleeping_hat2.gif'), 3: require('../../assets/mascot/gif/sleeping_hat3.gif') },
  angry: { 1: require('../../assets/mascot/gif/angry_hat1.gif'), 2: require('../../assets/mascot/gif/angry_hat2.gif'), 3: require('../../assets/mascot/gif/angry_hat3.gif') },
  happy: { 1: require('../../assets/mascot/gif/happy_hat1.gif'), 2: require('../../assets/mascot/gif/happy_hat2.gif'), 3: require('../../assets/mascot/gif/happy_hat3.gif') },
  neutral: { 1: require('../../assets/mascot/gif/neutral_hat1.gif'), 2: require('../../assets/mascot/gif/neutral_hat2.gif'), 3: require('../../assets/mascot/gif/neutral_hat3.gif') },
  sad: { 1: require('../../assets/mascot/gif/sad_hat1.gif'), 2: require('../../assets/mascot/gif/sad_hat2.gif'), 3: require('../../assets/mascot/gif/sad_hat3.gif') },
};
