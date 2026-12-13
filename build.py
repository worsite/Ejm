import base64
r='/home/user/Ejm/'
b=lambda f,m:'data:%s;base64,'%m+base64.b64encode(open(r+f,'rb').read()).decode()
c=open(r+'config.js',encoding='utf8').read()+'\nwindow.MT_LOGO = "%s";'%b('assets/logo.webp','image/webp')
h=open(r+'index.html',encoding='utf8').read()
h=h.replace('href="assets/favicon.png"','href="%s"'%b('assets/favicon.png','image/png'))
h=h.replace('<link rel="stylesheet" href="styles.css">','<style>\n%s\n</style>'%open(r+'styles.css',encoding='utf8').read())
h=h.replace('<script src="config.js"></script>','<script>\n%s\n</script>'%c).replace('<script src="app.js"></script>','<script>\n%s\n</script>'%open(r+'app.js',encoding='utf8').read())
open(r+'dist/Fundacion-MT.html','w',encoding='utf8').write(h)
