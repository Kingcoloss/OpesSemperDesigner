/**
 * Hostile markup for the generated-UI sanitizer (ADR-0005). Sources: classic vectors in the style of the OWASP
 * XSS Filter Evasion Cheat Sheet, public DOMPurify mutation-XSS reports (namespace confusion through svg, math
 * and style), and our own policy (form targets, base, meta refresh, link, srcset, ping).
 * Each entry is [label, markup].
 */
export const XSS_VECTORS: readonly (readonly [string, string])[] = [
	["script element", "<script>alert(1)</script>"],
	["img onerror", "<img src=x onerror=alert(1)>"],
	["svg onload", "<svg onload=alert(1)>"],
	["body onload", "<body onload=alert(1)>"],
	["details ontoggle", "<details open ontoggle=alert(1)>"],
	["source onerror", "<video><source onerror=alert(1)></video>"],
	["unknown element handler", "<xss onmouseover=alert(1)>hover</xss>"],
	["div onclick", '<div id="x" onclick="alert(1)">x</div>'],
	["javascript href", '<a href="javascript:alert(1)">x</a>'],
	["mixed-case scheme", '<a href="JaVaScRiPt:alert(1)">x</a>'],
	["tab inside scheme", '<a href="java&#x09;script:alert(1)">x</a>'],
	[
		"entity-encoded scheme",
		'<a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)">x</a>',
	],
	["leading control characters", '<a href=" &#14;  javascript:alert(1)">x</a>'],
	["vbscript href", '<a href="vbscript:msgbox(1)">x</a>'],
	[
		"data html href",
		'<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
	],
	["uppercase img scheme", "<IMG SRC=JaVaScRiPt:alert('XSS')>"],
	["quote breakout", '<IMG """><SCRIPT>alert("XSS")</SCRIPT>">'],
	["attribute breakout", '"><script>alert(1)</script>'],
	["split script tag", "<scr<script>ipt>alert(1)</scr</script>ipt>"],
	["iframe javascript", '<iframe src="javascript:alert(1)"></iframe>'],
	["iframe srcdoc", '<iframe srcdoc="<script>alert(1)</script>"></iframe>'],
	["object data", '<object data="javascript:alert(1)"></object>'],
	["embed src", '<embed src="javascript:alert(1)">'],
	[
		"form action",
		'<form action="javascript:alert(1)"><button>x</button></form>',
	],
	["button formaction", '<button formaction="javascript:alert(1)">x</button>'],
	["input image", '<input type="image" src="x" onerror="alert(1)">'],
	["math xlink", '<math><mi xlink:href="javascript:alert(1)">x</mi></math>'],
	[
		"svg a xlink",
		'<svg><a xlink:href="javascript:alert(1)"><text x="0" y="20">x</text></a></svg>',
	],
	[
		"svg animate onbegin",
		"<svg><animate onbegin=alert(1) attributeName=x dur=1s>",
	],
	[
		"svg set href",
		'<svg><set attributeName="href" to="javascript:alert(1)"/></svg>',
	],
	[
		"svg foreignObject",
		"<svg><foreignObject><img src=x onerror=alert(1)></foreignObject></svg>",
	],
	["svg script", "<svg><script>alert(1)</script></svg>"],
	[
		"svg style breakout",
		"<svg><style><img src=x onerror=alert(1)></style></svg>",
	],
	[
		"svg use data",
		'<svg><use href="data:image/svg+xml;base64,PHN2ZyBpZD0neCcgeG1sbnM9J2h0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnJz48aW1hZ2UgaHJlZj0nMScgb25lcnJvcj0nYWxlcnQoMSknLz48L3N2Zz4=#x"/></svg>',
	],
	[
		"mXSS math mglyph style comment",
		'<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
	],
	[
		"mXSS nested form math",
		"<form><math><mtext></form><form><mglyph><style></math><img src onerror=alert(1)>",
	],
	[
		"mXSS svg p style",
		'<svg></p><style><a id="</style><img src=1 onerror=alert(1)>">',
	],
	[
		"noscript title breakout",
		'<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
	],
	["template content", "<template><script>alert(1)</script></template>"],
	["base href", '<base href="javascript:alert(1)//">'],
	[
		"meta refresh",
		'<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
	],
	["link import", '<link rel="import" href="https://evil.example/x.html">'],
	[
		"target and ping",
		'<a href="https://example.com" target="_blank" ping="https://evil.example">x</a>',
	],
	["srcset", '<img src="x.png" srcset="javascript:alert(1) 1x" alt="">'],
	["DOM clobbering", '<form name="getElementById"></form><img name="body">'],
];
