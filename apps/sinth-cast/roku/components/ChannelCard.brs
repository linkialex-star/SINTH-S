sub init()
    m.card = m.top.findNode("card")
    m.num = m.top.findNode("num")
    m.name = m.top.findNode("name")
    m.cat = m.top.findNode("cat")
end sub

sub onContent()
    c = m.top.itemContent
    if c = invalid then return
    m.num.text = c.number.ToStr()
    star = ""
    if c.favorite then star = "  *"
    m.name.text = c.title + star
    m.cat.text = c.categoryLabel
end sub

sub onFocus()
    if m.top.focusPercent > 0.5 then
        m.card.color = "0xFFFFFFFF"
        m.num.color = "0xAEAEB2FF"
        m.name.color = "0x000000FF"
        m.cat.color = "0x555555FF"
    else
        m.card.color = "0x1C1C1EFF"
        m.num.color = "0x48484AFF"
        m.name.color = "0xFFFFFFFF"
        m.cat.color = "0x8E8E93FF"
    end if
end sub
