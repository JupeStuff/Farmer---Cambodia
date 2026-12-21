extends Node

signal status_changed(status: String)
signal chat_received(sender: String, text: String)
signal remote_pose(id: String, pos: Vector3, yaw: float, anim: String, name: String)

var ws := WebSocketPeer.new()
var status: String = "offline"
var server_url: String = ""
var player_name: String = "Khmer Farmer"
var my_id: String = ""
var players: Dictionary = {}
var _pose_timer: float = 0.0

func connect_server(url: String, p_name: String = "Khmer Farmer") -> void:
	server_url = url.strip_edges()
	player_name = p_name.strip_edges() if p_name.strip_edges() != "" else "Khmer Farmer"
	if server_url == "":
		disconnect_server()
		return
	var target := server_url
	if target.begins_with("https://"):
		target = "wss://" + target.substr(8)
	elif target.begins_with("http://"):
		target = "ws://" + target.substr(7)
	elif not target.begins_with("ws://") and not target.begins_with("wss://"):
		target = "wss://" + target
	if not target.ends_with("/ws"):
		target = target.trim_suffix("/") + "/ws"

	ws = WebSocketPeer.new()
	var err := ws.connect_to_url(target)
	if err == OK:
		status = "connecting"
		status_changed.emit(status)
	else:
		status = "offline"
		status_changed.emit(status)

func disconnect_server() -> void:
	ws.close()
	status = "offline"
	players.clear()
	status_changed.emit(status)

func send_json(data: Dictionary) -> void:
	if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		ws.send_text(JSON.stringify(data))

func send_pose(pos: Vector3, yaw: float, anim: String, tool: String) -> void:
	if status != "online":
		return
	_pose_timer += get_process_delta_time()
	if _pose_timer < 0.09:
		return
	_pose_timer = 0.0
	send_json({
		"type": "pose",
		"x": snapped(pos.x, 0.01),
		"y": snapped(pos.z, 0.01),
		"z": snapped(pos.y, 0.01),
		"yaw": snapped(yaw, 0.01),
		"anim": anim,
		"tool": tool
	})

func send_wave() -> void:
	send_json({ "type": "wave" })

func send_chat(text: String) -> void:
	if text.strip_edges() != "":
		send_json({ "type": "chat", "text": text.strip_edges() })

func _process(_delta: float) -> void:
	ws.poll()
	var rs := ws.get_ready_state()
	if rs == WebSocketPeer.STATE_OPEN and status != "online":
		status = "online"
		send_json({ "type": "profile", "name": player_name, "color": "#4fa3d1" })
		status_changed.emit(status)
	elif rs == WebSocketPeer.STATE_CLOSED and status != "offline":
		status = "offline"
		players.clear()
		status_changed.emit(status)

	while ws.get_available_packet_count() > 0:
		var pkt := ws.get_packet().get_string_from_utf8()
		var parsed = JSON.parse_string(pkt)
		if typeof(parsed) != TYPE_DICTIONARY:
			continue
		match parsed.get("type", ""):
			"welcome":
				my_id = str(parsed.get("you", {}).get("id", ""))
				for p in parsed.get("players", []):
					players[str(p.get("id", ""))] = p
			"player_join", "player_update":
				var p = parsed.get("player", {})
				players[str(p.get("id", ""))] = p
			"player_leave":
				players.erase(str(parsed.get("id", "")))
			"player_pose":
				var id := str(parsed.get("id", ""))
				if id != my_id:
					var nm := str(players.get(id, {}).get("name", "Friend"))
					remote_pose.emit(id, Vector3(float(parsed.get("x", 0)), float(parsed.get("z", 0)), float(parsed.get("y", 0))),
						float(parsed.get("yaw", 0)), str(parsed.get("anim", "Idle")), nm)
			"chat":
				var m = parsed.get("msg", {})
				chat_received.emit(str(m.get("name", "Village")), str(m.get("text", "")))
