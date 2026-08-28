declare const chrome: {
  runtime?: {
    onMessage?: {
      addListener(listener: (message: unknown) => void): void;
    };
  };
};
