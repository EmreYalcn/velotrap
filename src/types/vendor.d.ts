declare module 'ola' {
  interface OlaInstance {
    value: number;
    set(value: number | Record<string, number>, time?: number): void;
    [key: string]: any;
  }
  function Ola(init: number | Record<string, number>, time?: number): OlaInstance;
  export default Ola;
}
