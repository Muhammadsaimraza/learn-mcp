// React injection for esbuild
// This provides React and ReactDOM globally for the widget bundles
import React from "react";
import ReactDOM from "react-dom/client";

// Make React available globally for the iframe
if (typeof window !== "undefined") {
  window.React = React;
  window.ReactDOM = ReactDOM;
}

// Export for bundling
export { React, ReactDOM };