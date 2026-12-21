extends CanvasLayer

var clock_lbl: Label
var gold_lbl: Label
var bag_lbl: Label
var stam_bar: ProgressBar
var mp_btn: Button
var toast_lbl: Label
var npc_card: PanelContainer
var npc_title: Label
var npc_body: Label
var mp_card: PanelContainer
var mp_url_edit: LineEdit
var mp_name_edit: LineEdit
var tool_btns: Array[Button] = []
var _toast_t: float = 0.0

func _make_box_style(bg: Color, border: Color, rad: int = 10) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(rad)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 8
	sb.content_margin_bottom = 8
	return sb

func _ready() -> void:
	var dark_bg := Color(0.11, 0.08, 0.05, 0.80)
	var brass := Color(0.80, 0.65, 0.38, 0.55)

	# Minimal grounded top bar
	var top := PanelContainer.new()
	top.anchor_right = 1.0
	top.offset_left = 14; top.offset_top = 12; top.offset_right = -14; top.offset_bottom = 58
	top.add_theme_stylebox_override("panel", _make_box_style(dark_bg, brass, 10))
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

	bag_lbl = Label.new()
	bag_lbl.add_theme_color_override("font_color", Color(0.86, 0.88, 0.78))
	h.add_child(bag_lbl)

	stam_bar = ProgressBar.new()
	stam_bar.custom_minimum_size = Vector2(108, 12)
	stam_bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	stam_bar.max_value = 100
	stam_bar.value = GameManager.stamina
	stam_bar.show_percentage = false
	var sb_bg := StyleBoxFlat.new()
	sb_bg.bg_color = Color(0.20, 0.16, 0.11, 0.92)
	sb_bg.set_corner_radius_all(6)
	var sb_fill := StyleBoxFlat.new()
	sb_fill.bg_color = Color(0.46, 0.78, 0.28)
	sb_fill.set_corner_radius_all(6)
	stam_bar.add_theme_stylebox_override("background", sb_bg)
	stam_bar.add_theme_stylebox_override("fill", sb_fill)
	h.add_child(stam_bar)

	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(spacer)

	var buy_btn := Button.new()
	buy_btn.text = "Buy 5 Seeds (60)"
	buy_btn.pressed.connect(func(): GameManager.buy_seeds(5, 60))
	h.add_child(buy_btn)

	var sell_btn := Button.new()
	sell_btn.text = "Sell Harvest"
	sell_btn.pressed.connect(func(): GameManager.sell_all_produce())
	h.add_child(sell_btn)

	mp_btn = Button.new()
	mp_btn.text = "Solo"
	mp_btn.pressed.connect(func(): mp_card.visible = not mp_card.visible)
	h.add_child(mp_btn)

	# Bottom compact hotbar
	var hb := HBoxContainer.new()
	hb.anchor_left = 0.5; hb.anchor_right = 0.5; hb.anchor_top = 1.0; hb.anchor_bottom = 1.0
	hb.offset_left = -270; hb.offset_right = 270; hb.offset_top = -62; hb.offset_bottom = -14
	hb.alignment = BoxContainer.ALIGNMENT_CENTER
	hb.add_theme_constant_override("separation", 7)
	add_child(hb)

	var labels := ["1 Hand", "2 Hoe", "3 Water", "4 Scythe", "5 Seeds", "6 Rod"]
	for i in range(GameManager.tools.size()):
		var tid: String = GameManager.tools[i]
		var b := Button.new()
		b.text = labels[i]
		b.custom_minimum_size = Vector2(82, 40)
		b.pressed.connect(func(): GameManager.selected_tool = tid; GameManager.state_changed.emit())
		hb.add_child(b)
		tool_btns.append(b)

	# Controls micro-hint (outlined for crisp readability over grass/sand)
	var hint := Label.new()
	hint.text = "WASD Move · Shift Run · Right-Drag Orbit · Click Farm · E Talk · H Wave · F Rest"
	hint.anchor_left = 0.5; hint.anchor_right = 0.5; hint.anchor_top = 1.0; hint.anchor_bottom = 1.0
	hint.offset_left = -330; hint.offset_right = 330; hint.offset_top = -86; hint.offset_bottom = -66
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.add_theme_font_size_override("font_size", 12)
	hint.add_theme_color_override("font_color", Color(0.98, 0.94, 0.84, 0.96))
	hint.add_theme_color_override("font_outline_color", Color(0.08, 0.06, 0.03, 0.90))
	hint.add_theme_constant_override("outline_size", 4)
	add_child(hint)

	# Toast label
	toast_lbl = Label.new()
	toast_lbl.anchor_left = 0.5; toast_lbl.anchor_right = 0.5; toast_lbl.anchor_top = 1.0; toast_lbl.anchor_bottom = 1.0
	toast_lbl.offset_left = -260; toast_lbl.offset_right = 260; toast_lbl.offset_top = -120; toast_lbl.offset_bottom = -92
	toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_lbl.add_theme_color_override("font_color", Color(1.0, 0.91, 0.65))
	add_child(toast_lbl)

	# Khmer NPC Dialog Popup Card
	npc_card = PanelContainer.new()
	npc_card.visible = false
	npc_card.anchor_left = 0.5; npc_card.anchor_right = 0.5; npc_card.anchor_top = 1.0; npc_card.anchor_bottom = 1.0
	npc_card.offset_left = -240; npc_card.offset_right = 240; npc_card.offset_top = -255; npc_card.offset_bottom = -112
	npc_card.add_theme_stylebox_override("panel", _make_box_style(Color(0.16, 0.11, 0.07, 0.93), Color(0.88, 0.72, 0.36, 0.8), 14))
	add_child(npc_card)

	var nv := VBoxContainer.new()
	nv.add_theme_constant_override("separation", 6)
	npc_card.add_child(nv)
	npc_title = Label.new()
	npc_title.add_theme_color_override("font_color", Color(1.0, 0.88, 0.54))
	nv.add_child(npc_title)
	npc_body = Label.new()
	npc_body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	npc_body.add_theme_color_override("font_color", Color(0.96, 0.92, 0.84))
	nv.add_child(npc_body)
	var nclose := Button.new()
	nclose.text = "Close"
	nclose.pressed.connect(func(): npc_card.visible = false)
	nv.add_child(nclose)

	# Multiplayer Server Connection Card
	mp_card = PanelContainer.new()
	mp_card.visible = false
	mp_card.anchor_left = 0.5; mp_card.anchor_right = 0.5; mp_card.anchor_top = 0.5; mp_card.anchor_bottom = 0.5
	mp_card.offset_left = -210; mp_card.offset_right = 210; mp_card.offset_top = -95; mp_card.offset_bottom = 95
	mp_card.add_theme_stylebox_override("panel", _make_box_style(Color(0.15, 0.10, 0.06, 0.95), brass, 14))
	add_child(mp_card)

	var mv := VBoxContainer.new()
	mv.add_theme_constant_override("separation", 8)
	mp_card.add_child(mv)
	var mt := Label.new()
	mt.text = "Village Co-op Server (24/7 Cloud or Local)"
	mt.add_theme_color_override("font_color", Color(1.0, 0.88, 0.56))
	mv.add_child(mt)
	mp_name_edit = LineEdit.new()
	mp_name_edit.text = "Khmer Farmer"
	mp_name_edit.placeholder_text = "Your Name"
	mv.add_child(mp_name_edit)
	mp_url_edit = LineEdit.new()
	mp_url_edit.text = "ws://localhost:3000/ws"
	mp_url_edit.placeholder_text = "https://your-server.onrender.com"
	mv.add_child(mp_url_edit)
	var mrow := HBoxContainer.new()
	mrow.add_theme_constant_override("separation", 8)
	mv.add_child(mrow)
	var conn_b := Button.new()
	conn_b.text = "Connect"
	conn_b.pressed.connect(func():
		MPClient.connect_server(mp_url_edit.text, mp_name_edit.text)
		mp_card.visible = false
		_show_toast("Connecting to " + mp_url_edit.text)
	)
	mrow.add_child(conn_b)
	var close_b := Button.new()
	close_b.text = "Close"
	close_b.pressed.connect(func(): mp_card.visible = false)
	mrow.add_child(close_b)

	GameManager.state_changed.connect(_refresh)
	GameManager.toast_requested.connect(_show_toast)
	GameManager.npc_dialog_requested.connect(_show_npc)
	MPClient.status_changed.connect(func(s): mp_btn.text = "Online" if s == "online" else ("Joining..." if s == "connecting" else "Solo"))
	_refresh()

func _refresh() -> void:
	var s: String = str(GameManager.seasons[GameManager.season_index])
	clock_lbl.text = "%s · Day %d · %s · %s" % [s, GameManager.day, GameManager.format_clock(), GameManager.weather.capitalize()]
	gold_lbl.text = "%d Riel" % GameManager.money
	bag_lbl.text = "Rice %d · Lotus %d · Fish %d · Seeds %d" % [
		int(GameManager.inventory.get("rice", 0)),
		int(GameManager.inventory.get("lotus", 0)),
		int(GameManager.inventory.get("fish", 0)),
		GameManager.seeds
	]
	stam_bar.value = GameManager.stamina
	for i in range(tool_btns.size()):
		tool_btns[i].modulate = Color(1.0, 0.88, 0.45) if GameManager.tools[i] == GameManager.selected_tool else Color(1, 1, 1, 0.80)

func _show_npc(nm: String, role: String, km: String, rom: String, en: String) -> void:
	npc_title.text = "%s — %s" % [nm, role]
	npc_body.text = "%s\n(%s)\n%s" % [km, rom, en]
	npc_card.visible = true

func _show_toast(msg: String) -> void:
	toast_lbl.text = msg
	_toast_t = 3.2

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		if npc_card.visible or mp_card.visible:
			npc_card.visible = false
			mp_card.visible = false
			get_viewport().set_input_as_handled()

func _process(delta: float) -> void:
	if _toast_t > 0.0:
		_toast_t -= delta
		if _toast_t <= 0.0:
			toast_lbl.text = ""
