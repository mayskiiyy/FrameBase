export function ThemeScript() {
  const code = `(function(){try{var s=localStorage.getItem('fb-theme');var t=(s==='light'||s==='dark')?s:(window.matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');if(s!=='light'&&s!=='dark'){localStorage.setItem('fb-theme',t);}document.documentElement.classList.toggle('dark',t==='dark');}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
