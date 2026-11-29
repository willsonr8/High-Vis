/** @type {import('next').NextConfig} */
const nextConfig = {
    output: `standalone`,
    reactStrictMode: true,
    // the theme toggle lives in the bottom-left corner, where next's dev tools button sits by default
    devIndicators: {position: "bottom-right"},
};

export default nextConfig;
