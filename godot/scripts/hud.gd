extends CanvasLayer

var clock_lbl: Label
var gold_lbl: Label
var stam_bar: ProgressBar
var mp_btn: Button
var toast_lbl: Label
var tool_btns: Array[Button] = []
var _toast_t: float = 0.0

func _ready() -> void:
	# Minimal grounded top bar (clean, earthy, no emoji clutter!)
	var top := PanelContainer.new()
	top.anchor_right = 1.0
	top.offset_left = 14
	top.offset_top = 12
	top.offset_right = -14
	top.offset_bottom = 52
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.14, 0.10, 0.07, 0.78)
	sb.border_color = Color(0.82, 0.68, 0.40, 0.55)
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(10)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	top.add_theme_stylebox_override("panel", sb)
	add_child(top)

	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 18)
	top.add_child(h)

	clock_lbl = Label.new()
	clock_lbl.add_theme_color_override("font_color", Color(0.98, 0.92, 0.78))
	h.add_child(clock_lbl)

	gold_lbl = Label.new()
	gold_lbl.add_theme_color_override("font_color", Color(0.96, 0.78, 0.34))
	h.add_child(gold_lbl)

	stam_bar = ProgressBar.new()
	stam_bar.custom_minimum_size = Vector2(110, 14)
	stam_bar.max_value = 100
	stam_bar.show_percentage = false
	h.add_child(stam_bar)

	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(spacer)

	mp_btn = Button.new()
	mp_btn.text = "Solo (Connect Server)"
	mp_btn.pressed.connect(_on_mp_click)
	h.add_child(mp_btn)

	# Bottom compact hotbar
	var hb := HBoxContainer.new()
	hb.anchor_left = 0.5
	hb.anchor_right = 0.5
	hb.anchor_top = 1.0
	hb.anchor_bottom = 1.0
	hb.offset_left = -260
	hb.offset_right = 260
	hb.offset_top = -64
	hb.offset_bottom = -14
	hb.alignment = BoxContainer.ALIGNMENT_CENTER
	hb.add_theme_constant_override("separation", 8)
	add_child(hb)

	var labels := ["1 Hand", "2 Hoe", "3 Water", "4 Scythe", "5 Seeds", "6 Rod"]
	for i in range(GameManager.tools.size()):
		var tid: String = GameManager.tools[i]
		var b := Button.new()
		b.text = labels[i]
		b.custom_minimum_size = Vector2(78, 42)
		b.pressed.connect(func(): GameManager.selected_tool = tid; GameManager.state_changed.emit())
		hb.add_child(b)
		tool_btns.append(b)

	# Subtle toast banner
	toast_lbl = Label.new()
	toast_lbl.anchor_left = 0.5
	toast_lbl.anchor_right = 0.5
	toast_lbl.anchor_top = 1.0
	toast_lbl.anchor_bottom = 1.0
	toast_lbl.offset_left = -240
	toast_lbl.offset_right = 240
	toast_lbl.offset_top = -102
	toast_lbl.offset_bottom = -74
	toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_lbl.add_theme_color_override("font_color", Color(1.0, 0.92, 0.72))
	add_child(toast_lbl)

	GameManager.state_changed.connect(_refresh)
	GameManager.toast_requested.connect(_show_toast)
	MPClient.status_changed.connect(func(s): mp_btn.text = "Online" if s == "online" else ("Joining..." if s == "connecting" else "Solo (Connect Server)"))
	_refresh()

func _refresh() -> void:
	var s: String = str(GameManager.seasons[GameManager.season_index])
	clock_lbl.text = "%s · Day %d · %s (%s)" % [s, GameManager.day, GameManager.format_clock(), GameManager.weather.capitalize()]
	gold_lbl.text = "%d Riel" % GameManager.money
	stam_bar.value = GameManager.stamina
	for i in range(tool_btns.size()):
		tool_btns[i].modulate = Color(1.0, 0.88, 0.45) if GameManager.tools[i] == GameManager.selected_tool else Color(1, 1, 1, 0.82)

func _show_toast(msg: String) -> void:
	toast_lbl.text = msg
	_toast_t = 3.0

func _process(delta: float) -> void:
	if _toast_t > 0.0:
		_toast_t -= delta
		if _toast_t <= 0.0:
			toast_lbl.text = ""

func _on_mp_click() -> void:
	MPClient.connect_server("ws://localhost:3000/ws", "Farmer")
	_show_toast("Connecting to ws://localhost:3000/ws (edit URL in mp_client.gd for Render cloud server)")
