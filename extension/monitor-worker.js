// A dedicated worker schedules monitoring independently of the visible panel.
setInterval(()=>postMessage('tick'),5000);
postMessage('tick');
