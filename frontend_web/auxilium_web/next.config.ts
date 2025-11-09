import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: false, // Désactivé car cause des problèmes avec WebRTC (double PeerConnection)
};

export default nextConfig;
