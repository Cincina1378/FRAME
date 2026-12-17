const paths={
 menu:'M4 7h16M4 12h16M4 17h16',
 sun:'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 plus:'M12 5v14M5 12h14',
 'arrow-left':'M19 12H5M12 19l-7-7 7-7',
 hammer:'M14 4 20 10M12 6l6 6M4 20l9-9M3 17l4 4M11 4l4-2 5 5-2 4-4 1-5-5z',
 verified:'M5 12.5 10 17l9-10',
 home:'M3 11.5 12 4l9 7.5M5.5 10v10h13V10M9 20v-6h6v6',
 movie:'M4 5h16v14H4zM4 9h16M8 5v4M16 5v4',
 live:'M4 8v8M8 5v14M12 8v8M16 5v14M20 8v8',
 shorts:'M8 4h8l3 16H5zM9 9h6M10 13h4',
 channels:'M4 6h16v12H4zM8 10h8M8 14h5',
 subscriptions:'M5 6h14M5 12h14M5 18h14',
 history:'M4 12a8 8 0 1 0 2-5.5L4 9M4 4v5h5M12 8v4l3 2',
 playlist:'M4 6h12M4 11h12M4 16h8M19 13v7M15.5 16.5h7',
 liked:'M12 20s-7-4.5-8.5-9.5C1 5 7 2 12 7c5-5 11-2 8.5 3.5C19 15.5 12 20 12 20Z',
 messages:'M4 5h16v12H9l-5 4zM8 9h8M8 13h5',
 settings:'M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 search:'M20 20l-4.5-4.5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
 upload:'M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4',
 profile:'M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
 bell:'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'
};
export function icon(name){
 const d=paths[name]||paths.home;
 return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="'+d+'"/></svg>';
}
export function renderIcons(root=document){
 root.querySelectorAll('[data-icon]').forEach(node=>{node.innerHTML=icon(node.dataset.icon);});
}
