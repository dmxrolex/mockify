// The app's outlined icons come from Lucide (ISC licence, lucide.dev): one 24px grid, round caps
// and joins, one stroke style. Each icon map keeps its own <svg> wrapper and CSS (stroke width,
// size, colour), so this only turns a Lucide icon node into the shapes that go inside it.
import React from 'react';

export const glyph=node=>node.map(([tag,attrs],index)=>React.createElement(tag,{key:index,...attrs}));
