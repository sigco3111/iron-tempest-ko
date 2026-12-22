import {recordMetrics} from './metrics.js'

export default {
  async fetch(request,env){
    if(new URL(request.url).pathname==='/api/metrics')return recordMetrics(request,env.DB)
    return env.ASSETS?env.ASSETS.fetch(request):new Response(null,{status:404})
  }
}
