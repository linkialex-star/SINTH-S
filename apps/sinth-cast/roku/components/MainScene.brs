' Sinth Cast — dashboard IPTV: continuar assistindo, destaques, favoritos,
' fileiras por categoria, guia completo, busca e player com zapping.
' Fonte da grade: M3U embutida (data/sinth-cast.m3u); descrições do channels.json.
' Estado local (favoritos, último canal, recentes) no registry da Roku.

sub init()
    m.nav = m.top.findNode("nav")
    m.rows = m.top.findNode("rows")
    m.video = m.top.findNode("video")
    m.kicker = m.top.findNode("kicker")
    m.heroTitle = m.top.findNode("heroTitle")
    m.heroDesc = m.top.findNode("heroDesc")
    m.heroNum = m.top.findNode("heroNum")
    m.overlayTimer = m.top.findNode("overlayTimer")
    m.all = loadChannels()
    m.bySlug = {}
    for each ch in m.all
        m.bySlug[ch.slug] = ch
    end for
    m.favorites = loadSet("favorites")
    m.lastSlug = registryRead("lastChannel")
    m.recents = loadList("recents")
    m.featured = ["sbt", "record", "redetv", "cultura-fast", "red-bull-tv", "cindie-tv", "trace-brazuca", "loading-tv"]
    m.cats = []
    seen = {}
    for each ch in m.all
        if seen[ch.categoryLabel] = invalid then
            seen[ch.categoryLabel] = true
            m.cats.push(ch.categoryLabel)
        end if
    end for
    m.navItems = ["Início", "Buscar", "Favoritos", "Guia completo"]
    for each c in m.cats
        m.navItems.push(c)
    end for
    content = CreateObject("roSGNode", "ContentNode")
    for each item in m.navItems
        node = content.createChild("ContentNode")
        node.title = item
    end for
    m.nav.content = content
    m.view = "Início"
    m.rowChannels = []
    m.playSlug = ""
    showView("Início")
    m.nav.observeField("itemFocused", "onNavFocused")
    m.nav.observeField("itemSelected", "onNavSelected")
    m.rows.observeField("rowItemFocused", "onRowFocused")
    m.rows.observeField("rowItemSelected", "onRowSelected")
    m.overlayTimer.observeField("fire", "hideOverlay")
    m.nav.setFocus(true)
end sub

' ---------- grade ----------
function loadChannels() as object
    text = ReadAsciiFile("pkg:/data/sinth-cast.m3u")
    result = []
    if text <> "" then
        pending = invalid
        for each raw in text.Split(Chr(10))
            line = raw.Trim()
            if Left(line, 7) = "#EXTINF" then
                pending = { number: 0, slug: "", name: "", categoryLabel: "Canais", description: "", streamUrl: "" }
                comma = Instr(1, line, ",")
                if comma > 0 then pending.name = Mid(line, comma + 1)
                pending.categoryLabel = attr(line, "group-title")
                pending.slug = attr(line, "tvg-id")
                pending.number = Val(attr(line, "tvg-chno"))
            else if pending <> invalid and Left(line, 4) = "http" then
                pending.streamUrl = line
                result.push(pending)
                pending = invalid
            end if
        end for
    end if
    parsed = ParseJson(ReadAsciiFile("pkg:/data/channels.json"))
    if result.Count() = 0 then
        if parsed <> invalid then result = parsed
    else if parsed <> invalid then
        bySlug = {}
        for each ch in parsed
            bySlug[ch.slug] = ch
        end for
        for each ch in result
            if bySlug[ch.slug] <> invalid then ch.description = bySlug[ch.slug].description
        end for
    end if
    return result
end function

function attr(line as string, key as string) as string
    needle = key + "=" + Chr(34)
    start = Instr(1, line, needle)
    if start = 0 then return ""
    start = start + Len(needle)
    finish = Instr(start, line, Chr(34))
    if finish = 0 then return ""
    return Mid(line, start, finish - start)
end function

' ---------- registry ----------
function registryRead(key as string) as string
    section = CreateObject("roRegistrySection", "SinthCast")
    if section.Exists(key) then return section.Read(key)
    return ""
end function

sub registryWrite(key as string, value as string)
    section = CreateObject("roRegistrySection", "SinthCast")
    section.Write(key, value)
    section.Flush()
end sub

function loadSet(key as string) as object
    set = {}
    for each slug in registryRead(key).Split(",")
        if slug <> "" then set[slug] = true
    end for
    return set
end function

function loadList(key as string) as object
    list = []
    for each slug in registryRead(key).Split(",")
        if slug <> "" then list.push(slug)
    end for
    return list
end function

sub saveFavorites()
    slugs = []
    for each slug in m.favorites
        slugs.push(slug)
    end for
    registryWrite("favorites", slugs.Join(","))
end sub

' ---------- dashboard ----------
function channelsOf(category as string) as object
    list = []
    for each ch in m.all
        if ch.categoryLabel = category then list.push(ch)
    end for
    return list
end function

function slugsToChannels(slugs as object) as object
    list = []
    for each slug in slugs
        if m.bySlug[slug] <> invalid then list.push(m.bySlug[slug])
    end for
    return list
end function

sub addRow(root as object, title as string, channels as object)
    if channels.Count() = 0 then return
    row = root.createChild("ContentNode")
    row.title = title
    flat = []
    for each ch in channels
        node = row.createChild("ContentNode")
        node.title = ch.name
        node.number = ch.number
        node.categoryLabel = ch.categoryLabel
        node.favorite = (m.favorites[ch.slug] = true)
        flat.push(ch)
    end for
    m.rowChannels.push(flat)
end sub

sub showView(view as string)
    m.view = view
    m.rowChannels = []
    root = CreateObject("roSGNode", "ContentNode")
    if view = "Início" then
        if m.recents.Count() > 0 then addRow(root, "Vistos recentemente", slugsToChannels(m.recents))
        addRow(root, "Destaques", slugsToChannels(m.featured))
        favs = []
        for each ch in m.all
            if m.favorites[ch.slug] = true then favs.push(ch)
        end for
        addRow(root, "Favoritos", favs)
        for each c in m.cats
            addRow(root, c, channelsOf(c))
        end for
        hero = m.bySlug[m.lastSlug]
        if hero = invalid then hero = m.bySlug[m.featured[0]]
        if m.lastSlug <> "" and m.bySlug[m.lastSlug] <> invalid then
            updateHero(hero, "CONTINUAR ASSISTINDO")
        else
            updateHero(hero, "DESTAQUE")
        end if
    else if view = "Favoritos" then
        favs = []
        for each ch in m.all
            if m.favorites[ch.slug] = true then favs.push(ch)
        end for
        addRow(root, "Favoritos", favs)
        m.kicker.text = "FAVORITOS"
        m.heroTitle.text = favs.Count().ToStr() + " canais guardados"
        m.heroDesc.text = "Aperte * num canal para guardar ou tirar daqui."
        m.heroNum.text = ""
    else if view = "Guia completo" then
        for each c in m.cats
            addRow(root, c, channelsOf(c))
        end for
        m.kicker.text = "GUIA COMPLETO"
        m.heroTitle.text = m.all.Count().ToStr() + " canais ao vivo"
        m.heroDesc.text = "Grade da Sinth TV, agrupada por categoria."
        m.heroNum.text = ""
    else
        addRow(root, view, channelsOf(view))
        m.kicker.text = "CATEGORIA"
        m.heroTitle.text = view
        m.heroDesc.text = channelsOf(view).Count().ToStr() + " canais ao vivo."
        m.heroNum.text = ""
    end if
    m.rows.content = root
end sub

sub updateHero(ch as object, kicker as string)
    if ch = invalid then return
    m.kicker.text = kicker + "  ·  " + UCase(ch.categoryLabel) + "  ·  CANAL " + ch.number.ToStr()
    m.heroTitle.text = ch.name
    m.heroDesc.text = ch.description
    m.heroNum.text = ch.number.ToStr()
end sub

sub onNavFocused()
    view = m.navItems[m.nav.itemFocused]
    if view <> "Buscar" then showView(view)
end sub

sub onNavSelected()
    view = m.navItems[m.nav.itemFocused]
    if view = "Buscar" then
        openSearch()
    else
        showView(view)
        m.rows.setFocus(true)
    end if
end sub

sub openSearch()
    dialog = CreateObject("roSGNode", "KeyboardDialog")
    dialog.title = "Buscar canal"
    dialog.message = ["Nome do canal ou categoria"]
    dialog.buttons = ["Buscar", "Cancelar"]
    dialog.observeField("buttonSelected", "onSearchDone")
    m.top.dialog = dialog
end sub

sub onSearchDone(event as object)
    dialog = event.getRoSGNode()
    text = dialog.text
    m.top.dialog = invalid
    if dialog.buttonSelected <> 0 or text = "" then
        m.nav.setFocus(true)
        return
    end if
    needle = LCase(text)
    results = []
    for each ch in m.all
        if Instr(1, LCase(ch.name + " " + ch.categoryLabel), needle) > 0 then results.push(ch)
    end for
    m.rowChannels = []
    root = CreateObject("roSGNode", "ContentNode")
    addRow(root, "Resultados para " + Chr(34) + text + Chr(34), results)
    m.rows.content = root
    m.kicker.text = "BUSCA"
    m.heroTitle.text = results.Count().ToStr() + " resultados"
    m.heroDesc.text = "OK para assistir. Voltar retorna ao início."
    m.heroNum.text = ""
    m.view = "Busca"
    m.rows.setFocus(true)
end sub

function focusedChannel() as object
    pos = m.rows.rowItemFocused
    if pos = invalid or pos.Count() < 2 then return invalid
    if pos[0] < 0 or pos[0] >= m.rowChannels.Count() then return invalid
    row = m.rowChannels[pos[0]]
    if pos[1] < 0 or pos[1] >= row.Count() then return invalid
    return row[pos[1]]
end function

sub onRowFocused()
    ch = focusedChannel()
    if ch <> invalid then updateHero(ch, "AO VIVO AGORA")
end sub

sub onRowSelected()
    ch = focusedChannel()
    if ch <> invalid then playChannel(ch)
end sub

' ---------- player ----------
sub playChannel(ch as object)
    m.playSlug = ch.slug
    m.lastSlug = ch.slug
    registryWrite("lastChannel", ch.slug)
    recents = [ch.slug]
    for each slug in m.recents
        if slug <> ch.slug and recents.Count() < 10 then recents.push(slug)
    end for
    m.recents = recents
    registryWrite("recents", recents.Join(","))
    content = CreateObject("roSGNode", "ContentNode")
    content.url = ch.streamUrl
    content.title = ch.name
    content.streamFormat = "hls"
    m.video.content = content
    m.video.visible = true
    m.video.setFocus(true)
    m.video.control = "play"
    showOverlay(ch)
end sub

sub showOverlay(ch as object)
    star = ""
    if m.favorites[ch.slug] = true then star = "  *"
    m.top.findNode("ovNum").text = ch.number.ToStr()
    m.top.findNode("ovTitle").text = ch.name + star
    m.top.findNode("ovDesc").text = ch.categoryLabel + "  ·  " + ch.description
    for each id in ["overlayBg", "ovNum", "ovTitle", "ovDesc", "ovHint"]
        m.top.findNode(id).visible = true
    end for
    m.overlayTimer.control = "start"
end sub

sub hideOverlay()
    for each id in ["overlayBg", "ovNum", "ovTitle", "ovDesc", "ovHint"]
        m.top.findNode(id).visible = false
    end for
end sub

sub stopVideo()
    m.video.control = "stop"
    m.video.visible = false
    hideOverlay()
    m.playSlug = ""
    showView(m.view)
    m.rows.setFocus(true)
end sub

sub zap(step as integer)
    index = -1
    for i = 0 to m.all.Count() - 1
        if m.all[i].slug = m.playSlug then index = i
    end for
    if index < 0 then return
    nextIndex = (index + step + m.all.Count()) mod m.all.Count()
    playChannel(m.all[nextIndex])
end sub

sub toggleFavorite(slug as string)
    if m.favorites[slug] = true then
        m.favorites.Delete(slug)
    else
        m.favorites[slug] = true
    end if
    saveFavorites()
end sub

function onKeyEvent(key as string, press as boolean) as boolean
    if not press then return false
    if m.video.visible then
        if key = "back" then
            stopVideo()
            return true
        else if key = "up" or key = "channelup" then
            zap(1)
            return true
        else if key = "down" or key = "channeldown" then
            zap(-1)
            return true
        else if key = "options" then
            toggleFavorite(m.playSlug)
            showOverlay(m.bySlug[m.playSlug])
            return true
        else if key = "play" then
            if m.video.state = "playing" then
                m.video.control = "pause"
            else
                m.video.control = "play"
            end if
            showOverlay(m.bySlug[m.playSlug])
            return true
        else if key = "OK" or key = "info" then
            showOverlay(m.bySlug[m.playSlug])
            return true
        end if
        return true
    end if
    if key = "right" and m.nav.hasFocus() then
        m.rows.setFocus(true)
        return true
    end if
    if key = "left" and m.rows.hasFocus() then
        m.nav.setFocus(true)
        return true
    end if
    if key = "options" and m.rows.hasFocus() then
        ch = focusedChannel()
        if ch <> invalid then
            toggleFavorite(ch.slug)
            showView(m.view)
            m.rows.setFocus(true)
        end if
        return true
    end if
    if key = "back" and m.view <> "Início" then
        showView("Início")
        m.nav.jumpToItem = 0
        m.nav.setFocus(true)
        return true
    end if
    return false
end function
