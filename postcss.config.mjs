import postcssImport from 'postcss-import';

export default {
    // Astro's Tailwind integration adds nesting, Tailwind and Autoprefixer after imports.
    plugins: [postcssImport()]
};
